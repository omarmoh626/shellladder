#!/usr/bin/env python3
"""ShellLadder lab daemon.

Runs as root inside the lab container. Listens on a unix socket shared with the app container.
Offers a FIXED set of operations. There is no operation that runs an arbitrary command.

Wire format (both directions): 1 byte type, 4 byte big-endian length, payload.
  0 DATA    raw terminal bytes
  1 RESIZE  cols u16, rows u16 (big-endian)
  2 EXIT    JSON {"code": int, "reason": str}
  3 CTRL    JSON reply or event
  4 REQ     JSON request (first frame of every connection)
"""
import asyncio
import fcntl
import hmac
import json
import logging
import os
import pty
import pwd
import re
import secrets
import signal
import struct
import sys
import termios
import time
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ladderlib as L  # noqa: E402
import levels  # noqa: E402
import services  # noqa: E402

T_DATA, T_RESIZE, T_EXIT, T_CTRL, T_REQ = 0, 1, 2, 3, 4
SOCK_DIR = "/run/ladder"
SOCK_PATH = f"{SOCK_DIR}/ctl.sock"
TOKEN_PATH = f"{SOCK_DIR}/token"
APP_GID = int(os.environ.get("LADDER_APP_GID", "11900"))
BOOT_ID = uuid.uuid4().hex
RING_MAX = 64 * 1024
MAX_FRAME = 1 << 20
MAX_SESSIONS = 12
TERM_RE = re.compile(r"^[A-Za-z0-9._+-]{1,40}$")
PATH_ENV = "/usr/local/bin:/usr/bin:/bin:/usr/local/games:/usr/games"

logging.basicConfig(level=logging.INFO, format="labd %(levelname)s %(message)s", stream=sys.stdout)
log = logging.getLogger("labd")

TOKEN = ""
sessions = {}   # key -> Session
loop = None


def frame(t, payload=b""):
    return bytes([t]) + struct.pack(">I", len(payload)) + payload


async def read_frame(reader):
    hdr = await reader.readexactly(5)
    n = struct.unpack(">I", hdr[1:])[0]
    if n > MAX_FRAME:
        raise ValueError("frame too large")
    return hdr[0], (await reader.readexactly(n) if n else b"")


class Conn:
    def __init__(self, writer):
        self.writer = writer
        self.closed = False

    def send(self, t, payload=b""):
        if self.closed:
            return
        try:
            self.writer.write(frame(t, payload))
        except Exception:
            self.closed = True

    def ctrl(self, obj):
        self.send(T_CTRL, json.dumps(obj).encode())

    def close(self):
        if not self.closed:
            self.closed = True
            try:
                self.writer.close()
            except Exception:
                pass


class Session:
    def __init__(self, key, level, role, user, pid, fd, cols, rows):
        self.key, self.level, self.role, self.user = key, level, role, user
        self.pid, self.fd = pid, fd
        self.cols, self.rows = cols, rows
        self.ring = bytearray()
        self.conn = None
        self.wbuf = bytearray()
        self.ended = False
        self.reason = "exit"
        self.created = time.time()
        self.last_seen = self.created   # last time someone was attached or typed; decides which detached shell is let go first

    # PTY output -> ring buffer + attached connection
    def on_readable(self):
        try:
            data = os.read(self.fd, 65536)
        except BlockingIOError:
            return
        except OSError:
            data = b""
        if not data:
            loop.remove_reader(self.fd)
            poll_exits()
            return
        self.ring += data
        if len(self.ring) > RING_MAX:
            del self.ring[: len(self.ring) - RING_MAX]
        if self.conn:
            self.conn.send(T_DATA, data)

    def write(self, data):
        self.wbuf += data
        self.flush()

    def flush(self):
        while self.wbuf and not self.ended:
            try:
                n = os.write(self.fd, self.wbuf)
            except BlockingIOError:
                loop.add_writer(self.fd, self.flush)
                return
            except OSError:
                return
            del self.wbuf[:n]
        try:
            loop.remove_writer(self.fd)
        except Exception:
            pass

    def resize(self, cols, rows):
        cols, rows = max(1, min(cols, 500)), max(1, min(rows, 200))
        self.cols, self.rows = cols, rows
        try:
            fcntl.ioctl(self.fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))
        except OSError:
            pass


def role_user(mod, level, role):
    """Which account a terminal role logs in as. None means the level's own account."""
    return mod.ROLES[role] or L.user_name(level)


def spawn(level, role, cols, rows, term):
    mod = levels.load(level)
    user = role_user(mod, level, role)
    pw = pwd.getpwnam(user)
    pid, fd = pty.fork()
    if pid == 0:  # ---- child: becomes the learner's login shell
        try:
            signal.signal(signal.SIGPIPE, signal.SIG_DFL)
            signal.signal(signal.SIGXFSZ, signal.SIG_DFL)
            signal.pthread_sigmask(signal.SIG_SETMASK, [])
            os.closerange(3, 4096)
            os.initgroups(user, pw.pw_gid)
            os.setgid(pw.pw_gid)
            os.setuid(pw.pw_uid)
            os.umask(0o022)
            os.chdir(pw.pw_dir)
            fcntl.ioctl(0, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))
            env = {
                "HOME": pw.pw_dir, "USER": user, "LOGNAME": user, "SHELL": pw.pw_shell,
                "PATH": PATH_ENV, "TERM": term, "LANG": "C.UTF-8",
            }
            shell = pw.pw_shell
            os.execve(shell, ["-" + os.path.basename(shell)], env)
        except BaseException:
            os._exit(127)
    os.set_blocking(fd, False)
    s = Session(f"L{level:02d}:{role}", level, role, user, pid, fd, cols, rows)
    loop.add_reader(fd, s.on_readable)
    return s


def end_session(s, reason=None, code=None):
    if s.ended:
        return
    s.ended = True
    if reason:
        s.reason = reason
    try:
        loop.remove_reader(s.fd)
        loop.remove_writer(s.fd)
    except Exception:
        pass
    try:
        os.close(s.fd)
    except OSError:
        pass
    sessions.pop(s.key, None)
    if s.conn:
        s.conn.send(T_EXIT, json.dumps({"code": code, "reason": s.reason}).encode())
        c = s.conn
        s.conn = None
        loop.call_later(0.2, c.close)


def poll_exits():
    for s in list(sessions.values()):
        try:
            pid, status = os.waitpid(s.pid, os.WNOHANG)
        except ChildProcessError:
            pid, status = s.pid, 0
        if pid:
            # drain whatever the shell wrote last
            while True:
                try:
                    data = os.read(s.fd, 65536)
                except (BlockingIOError, OSError):
                    break
                if not data:
                    break
                s.ring += data
                if s.conn:
                    s.conn.send(T_DATA, data)
            end_session(s, code=os.waitstatus_to_exitcode(status))


def kill_session(s, reason):
    try:
        os.kill(s.pid, signal.SIGHUP)
    except ProcessLookupError:
        pass
    deadline = time.monotonic() + 1.0
    while time.monotonic() < deadline:
        try:
            pid, status = os.waitpid(s.pid, os.WNOHANG)
        except ChildProcessError:
            pid = s.pid
        if pid:
            break
        time.sleep(0.02)
    else:
        try:
            os.kill(s.pid, signal.SIGKILL)
            os.waitpid(s.pid, 0)
        except (ProcessLookupError, ChildProcessError):
            pass
    end_session(s, reason=reason, code=None)


# --------------------------------------------------------------------- ops
def provisioned_levels():
    out = {}
    for n in levels.IMPLEMENTED:
        m = L.load_manifest(n)
        if m:
            out[str(n)] = {"instance": m["instance"]}
    return out


def _ctx(req):
    n = int(req["level"])
    levels.load(n)
    return n, L.LevelCtx(n, str(req.get("instance", "1")), req.get("secrets"))


def _provision_full(ctx, mod):
    ctx.cleanup_previous(L.load_manifest(ctx.level))
    ctx.clean_temp()
    ctx.common()
    ctx.restore_skeleton()
    mod.provision(ctx)
    ctx.finish()


def op_hello(req):
    return {"ok": True, "boot_id": BOOT_ID, "version": 1, "provisioned": provisioned_levels(),
            "sessions": sorted(sessions)}


def op_provision(req):
    n, ctx = _ctx(req)
    mod = levels.load(n)
    cur = L.load_manifest(n)
    if cur and cur["instance"] == ctx.instance:
        os.makedirs(L.PASS_DIR, exist_ok=True)
        return {"ok": True, "changed": False}
    if cur:  # new instance: starting state must match the new credentials
        _end_level_processes(n, "reprovision")
        L.wipe_dir_contents(ctx.home)
    _provision_full(ctx, mod)
    log.info("provisioned level %d instance %s", n, ctx.instance)
    return {"ok": True, "changed": True}


def _end_level_processes(n, reason):
    mod = levels.load(n)
    for s in [s for s in sessions.values() if s.level == n]:
        kill_session(s, reason)
    for user in {L.user_name(n), *(u for u in mod.ROLES.values() if u), *getattr(mod, "PROCESS_USERS", [])}:
        L.kill_user_processes(L.uid_of(user))


def op_scope(req):
    n, ctx = _ctx(req)
    return {"ok": True, "scope": levels.load(n).scope(ctx)}


def op_reset(req):
    n, ctx = _ctx(req)
    mod = levels.load(n)
    _end_level_processes(n, "reset")
    L.wipe_dir_contents(ctx.home)
    _provision_full(ctx, mod)
    log.info("reset level %d instance %s", n, ctx.instance)
    return {"ok": True, "scope": mod.scope(ctx)}


def _runtime_checks():
    out = []
    try:
        m, sl = os.openpty()
        os.close(m)
        os.close(sl)
        out.append(L.check("pty", "Pseudo-terminals can be allocated", "infrastructure", "ok"))
    except OSError as e:
        out.append(L.check("pty", "Pseudo-terminals can be allocated", "infrastructure", "fail", str(e)))
    # setuid really works in this container runtime (needed by later levels)
    probe = "/opt/ladder-selftest/suid_probe"
    try:
        res = L.run_as_capture(L.user_name(0), [probe]).split()
        want = str(L.uid_of(L.user_name(1)))
        ok = len(res) == 4 and res[0] == str(L.uid_of(L.user_name(0))) and res[1] == want
        out.append(L.check("setuid", "Setuid binaries change the effective user in this runtime",
                           "infrastructure", "ok" if ok else "fail",
                           "" if ok else f"Expected euid {want}, saw {res[1] if len(res) > 1 else '?'}. "
                                         "Docker may be mounting the image with nosuid or no-new-privileges."))
    except Exception as e:  # noqa: BLE001
        out.append(L.check("setuid", "Setuid binaries change the effective user in this runtime",
                           "infrastructure", "unknown", f"self-test could not run: {e}"))
    try:
        with open("/proc/self/status") as f:
            nnp = [ln for ln in f if ln.startswith("NoNewPrivs")][0].split()[1]
        out.append(L.check("nnp", "no_new_privs is off (required for setuid levels)", "infrastructure",
                           "ok" if nnp == "0" else "fail", "" if nnp == "0" else "NoNewPrivs is set"))
    except Exception as e:  # noqa: BLE001
        out.append(L.check("nnp", "no_new_privs is off", "infrastructure", "unknown", str(e)))
    out.append(L.check("disk", "Enough free disk in the lab", "infrastructure",
                       "ok" if L.disk_usage_ok() else "fail", ""))
    return out


def op_health(req):
    n, ctx = _ctx(req)
    mod = levels.load(n)
    manifest = L.load_manifest(n)
    checks = _runtime_checks()
    checks += [L.check("user", f"Account {ctx.user} exists", "infrastructure", "ok")]
    st = os.stat(ctx.home)
    home_ok = st.st_uid == ctx.uid and (st.st_mode & 0o7777) == 0o750
    checks.append(L.check("home", "Home directory has intended owner and mode", "infrastructure",
                          "ok" if home_ok else "changed", "" if home_ok else "owner or mode differs"))
    try:
        pst = os.stat(f"{L.PASS_DIR}/{ctx.user}")
        pok = pst.st_uid == ctx.uid and (pst.st_mode & 0o7777) == 0o400
    except FileNotFoundError:
        pok = False
    checks.append(L.check("passfile", "Level password file present with owner-only read", "infrastructure",
                          "ok" if pok else "fail", "" if pok else "missing or wrong permissions"))
    checks += services.infra_checks()
    checks += mod.checks(ctx, manifest)
    return {"ok": True, "boot_id": BOOT_ID, "checks": checks,
            "sessions": [k for k, s in sessions.items() if s.level == n],
            "user_processes": L.count_user_processes(ctx.uid)}


def op_kill(req):
    if req.get("all"):
        # End every shell and every process of this level's accounts (used when progress is reset: the old instance's
        # shells must not outlive it). Levels that were never provisioned have nothing to end.
        n = int(req["level"])
        _end_level_processes(n, "reset")
        return {"ok": True, "killed": True}
    key = f"L{int(req['level']):02d}:{req.get('role', 'target')}"
    s = sessions.get(key)
    if s:
        kill_session(s, "killed")
    return {"ok": True, "killed": bool(s)}


OPS = {"hello": op_hello, "provision": op_provision, "scope": op_scope, "reset": op_reset,
       "health": op_health, "kill": op_kill}


# ------------------------------------------------------------- connections
async def attach(conn, reader, req):
    n = int(req["level"])
    mod = levels.load(n)
    role = req.get("role", "target")
    if role not in mod.ROLES:
        conn.ctrl({"ok": False, "error": "bad_role"})
        return
    if not L.load_manifest(n):
        conn.ctrl({"ok": False, "error": "not_provisioned"})
        return
    gate = getattr(mod, "GATES", {}).get(role)      # a later phase of a mission opens only after the earlier phase's check passed
    if gate and not os.path.exists(gate(n) if callable(gate) else gate):
        conn.ctrl({"ok": False, "error": "phase_locked"})
        return
    cols = int(req.get("cols", 80))
    rows = int(req.get("rows", 24))
    term = req.get("term", "xterm-256color")
    if not TERM_RE.match(term):
        term = "xterm-256color"
    key = f"L{n:02d}:{role}"
    s = sessions.get(key)
    created = False
    if s is None:
        if len(sessions) >= MAX_SESSIONS:
            # Shells of levels you left keep running (so you can come back to them). At the limit, the one that nobody has
            # been attached to for longest is ended to make room. A shell somebody is looking at is never taken away.
            detached = [x for x in sessions.values() if x.conn is None]
            if not detached:
                conn.ctrl({"ok": False, "error": "too_many_sessions"})
                return
            victim = min(detached, key=lambda x: x.last_seen)
            log.info("session limit: ending the longest-detached shell %s to make room for L%02d:%s", victim.key, n, role)
            kill_session(victim, "limit")
        s = spawn(n, role, cols, rows, term)
        sessions[key] = s
        created = True
        log.info("spawned %s pid=%d", key, s.pid)
    else:
        s.resize(cols, rows)
    if s.conn and s.conn is not conn:
        s.conn.ctrl({"evicted": True})
        s.conn.close()
    s.conn = conn
    s.last_seen = time.time()
    conn.ctrl({"ok": True, "created": created, "boot_id": BOOT_ID, "key": key})
    if not created and s.ring:
        conn.send(T_DATA, bytes(s.ring))
    conn.ctrl({"replay_done": True})   # lets the page print its notice after the restored output
    try:
        while True:
            t, payload = await read_frame(reader)
            s.last_seen = time.time()
            if t == T_DATA:
                s.write(payload)
            elif t == T_RESIZE and len(payload) == 4:
                c, r = struct.unpack(">HH", payload)
                s.resize(c, r)
    finally:
        s.last_seen = time.time()
        if s.conn is conn:
            s.conn = None  # PTY and shell keep running; only the viewer left


async def handle(reader, writer):
    conn = Conn(writer)
    try:
        t, payload = await read_frame(reader)
        if t != T_REQ:
            return
        req = json.loads(payload)
        if not hmac.compare_digest(str(req.get("token", "")), TOKEN):
            conn.ctrl({"ok": False, "error": "auth"})
            return
        op = req.get("op")
        if op == "attach":
            await attach(conn, reader, req)
        elif op in OPS:
            try:
                conn.ctrl(OPS[op](req))
            except KeyError as e:
                conn.ctrl({"ok": False, "error": "unknown_level_or_field", "detail": str(e)})
            except Exception as e:  # noqa: BLE001
                log.exception("op %s failed", op)
                conn.ctrl({"ok": False, "error": "op_failed", "detail": type(e).__name__})
        else:
            conn.ctrl({"ok": False, "error": "unknown_op"})
        await writer.drain()
    except (asyncio.IncompleteReadError, ConnectionResetError, BrokenPipeError):
        pass
    except Exception:  # noqa: BLE001
        log.exception("connection error")
    finally:
        conn.close()


def prepare_socket_dir():
    os.makedirs(SOCK_DIR, exist_ok=True)
    os.chown(SOCK_DIR, 0, APP_GID)
    os.chmod(SOCK_DIR, 0o750)
    global TOKEN
    TOKEN = secrets.token_hex(32)
    fd = os.open(TOKEN_PATH, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o640)
    try:
        os.fchown(fd, 0, APP_GID)
        os.fchmod(fd, 0o640)
        os.write(fd, TOKEN.encode())
    finally:
        os.close(fd)
    try:
        os.unlink(SOCK_PATH)
    except FileNotFoundError:
        pass


async def main():
    global loop
    loop = asyncio.get_running_loop()
    os.makedirs(L.STATE_DIR, mode=0o700, exist_ok=True)
    os.chmod(L.STATE_DIR, 0o700)
    prepare_socket_dir()
    old = os.umask(0o117)
    server = await asyncio.start_unix_server(handle, path=SOCK_PATH)
    os.umask(old)
    os.chown(SOCK_PATH, 0, APP_GID)
    os.chmod(SOCK_PATH, 0o660)
    stop = asyncio.Event()
    loop.add_signal_handler(signal.SIGTERM, stop.set)
    loop.add_signal_handler(signal.SIGINT, stop.set)
    loop.add_signal_handler(signal.SIGCHLD, poll_exits)
    services.start_infra()
    services.restore()
    log.info("ready boot_id=%s socket=%s", BOOT_ID, SOCK_PATH)

    async def watch():
        while True:
            await asyncio.sleep(3)
            try:
                services.watchdog()
            except Exception:  # noqa: BLE001
                log.exception("watchdog")
    watcher = asyncio.create_task(watch())
    await stop.wait()
    watcher.cancel()
    log.info("shutting down: ending %d session(s)", len(sessions))
    server.close()
    for s in list(sessions.values()):
        kill_session(s, "shutdown")
    services.stop_all()
    for n in levels.IMPLEMENTED:
        try:
            L.kill_user_processes(L.uid_of(L.user_name(n)), signal.SIGTERM)
        except KeyError:
            pass
    try:
        os.unlink(SOCK_PATH)
    except FileNotFoundError:
        pass
    log.info("bye")


if __name__ == "__main__":
    asyncio.run(main())
