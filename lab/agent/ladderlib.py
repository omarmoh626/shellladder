"""Helpers for the lab daemon: safe file writes, manifests, access probes.

Runs as root inside the lab container. Learner users own their home dirs, so every
write that root does into a learner-controlled directory is done with O_NOFOLLOW
walks over directory file descriptors. A learner cannot redirect a root write with
a symlink.
"""
import errno
import hashlib
import grp
import json
import os
import pwd
import random
import re
import shutil
import signal
import stat
import subprocess
import tempfile
import time

STATE_DIR = "/var/lib/ladder"
# Data the unprivileged service account (ladsvc) must reach while running. STATE_DIR is root-only, so it lives beside it.
SVC_DATA = "/var/lib/clinic-svc"
MANIFEST_DIR = f"{STATE_DIR}/manifests"
PASS_DIR = "/etc/ladder_pass"
WORK_ROOT = "/work"
SKEL = "/etc/skel"
SECRET_RE = re.compile(r"^[A-Za-z0-9]{32}$")
UID_BASE = 11000
TEMP_DIRS = ("/tmp", "/var/tmp", "/dev/shm")


def user_name(n):
    """Account of mission number n. 0-34: ladder levels. 100+k: practice P0k. 200+k: variation V0k. 301-312: mission E0k.
    400: the original capstone (app id C34), account cap34."""
    if n == 400:
        return "cap34"
    if n >= 300:
        return f"ex{n - 300:02d}"
    if n >= 200:
        return f"var{n - 200:02d}"
    if n >= 100:
        return f"prac{n - 100:02d}"
    return f"rung{n:02d}"


def is_ladder(n):
    return n < 100


def uid_of(name):
    return pwd.getpwnam(name).pw_uid


# ---------------------------------------------------------------- safe fs ops
def open_dir_nofollow(path, create_as=None):
    """Open an absolute directory path, refusing any symlink on the way."""
    assert path.startswith("/")
    fd = os.open("/", os.O_RDONLY | os.O_DIRECTORY)
    try:
        for part in [p for p in path.split("/") if p]:
            try:
                nfd = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            except FileNotFoundError:
                if create_as is None:
                    raise
                os.mkdir(part, 0o755, dir_fd=fd)
                nfd = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nfd
        return fd
    except BaseException:
        os.close(fd)
        raise


def _walk_to(dirfd, parts, mode_new=0o755, owner=None):
    """Descend through relative dir components, creating them. Never follows symlinks."""
    fd = os.dup(dirfd)
    try:
        for part in parts:
            try:
                nfd = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            except FileNotFoundError:
                os.mkdir(part, mode_new, dir_fd=fd)
                if owner:
                    os.chown(part, owner[0], owner[1], dir_fd=fd, follow_symlinks=False)
                nfd = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nfd
        return fd
    except BaseException:
        os.close(fd)
        raise


def safe_write(root, rel, data, uid, gid, mode, dir_owner=None):
    """Atomically create root/rel with given owner and mode. Replaces symlinks, never follows.
    Directories created on the way belong to `dir_owner` (default: the file's owner)."""
    if isinstance(data, str):
        data = data.encode()
    rootfd = open_dir_nofollow(root)
    try:
        parts = [p for p in rel.split("/") if p]
        name = parts[-1]
        dfd = _walk_to(rootfd, parts[:-1], owner=dir_owner or (uid, gid))
        try:
            tmp = f".ladder-tmp-{os.getpid()}-{time.monotonic_ns()}"
            fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=dfd)
            try:
                os.write(fd, data)
                os.fchown(fd, uid, gid)
                os.fchmod(fd, mode)
            finally:
                os.close(fd)
            os.rename(tmp, name, src_dir_fd=dfd, dst_dir_fd=dfd)
        finally:
            os.close(dfd)
    finally:
        os.close(rootfd)


def safe_mkdir(root, rel, uid, gid, mode, dir_owner=None):
    rootfd = open_dir_nofollow(root)
    try:
        dfd = _walk_to(rootfd, [p for p in rel.split("/") if p], mode_new=mode, owner=dir_owner or (uid, gid))
        try:
            os.fchown(dfd, uid, gid)
            os.fchmod(dfd, mode)
        finally:
            os.close(dfd)
    finally:
        os.close(rootfd)


def wipe_dir_contents(path):
    """Delete everything inside path without following symlinks. Keeps path itself."""
    fd = open_dir_nofollow(path)
    try:
        _wipe_fd(fd)
    finally:
        os.close(fd)


def _wipe_fd(fd):
    with os.scandir(fd) as it:
        entries = list(it)
    for e in entries:
        if e.is_dir(follow_symlinks=False):
            sub = os.open(e.name, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            try:
                os.fchmod(sub, 0o700)
                _wipe_fd(sub)
            finally:
                os.close(sub)
            os.rmdir(e.name, dir_fd=fd)
        else:
            os.unlink(e.name, dir_fd=fd)


def sha256_file_nofollow(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        h = hashlib.sha256()
        while True:
            b = os.read(fd, 65536)
            if not b:
                break
            h.update(b)
        return h.hexdigest()
    finally:
        os.close(fd)


# ------------------------------------------------------------- access probes
def probe_access(user, path, want_dir=False):
    """Fork, drop to `user`, try to open `path`. Returns 'ok' or an errno name. Prints nothing."""
    pw = pwd.getpwnam(user)
    r, w = os.pipe()
    pid = os.fork()
    if pid == 0:
        code = 0
        try:
            os.close(r)
            signal.signal(signal.SIGPIPE, signal.SIG_DFL)
            os.initgroups(user, pw.pw_gid)
            os.setgid(pw.pw_gid)
            os.setuid(pw.pw_uid)
            flags = os.O_RDONLY | (os.O_DIRECTORY if want_dir else 0)
            fd = os.open(path, flags)
            if not want_dir:
                os.read(fd, 1)
            os.close(fd)
        except OSError as e:
            code = e.errno or 255
        except BaseException:
            code = 255
        os._exit(code)
    os.close(w)
    os.close(r)
    _, status = os.waitpid(pid, 0)
    code = os.waitstatus_to_exitcode(status)
    return "ok" if code == 0 else errno.errorcode.get(code, f"E{code}")


def run_as_capture(user, argv, timeout=5.0):
    """Run a fixed argv as `user` (setuid applied by fork), capture stdout. Used by self-tests only."""
    pw = pwd.getpwnam(user)
    r, w = os.pipe()
    pid = os.fork()
    if pid == 0:
        try:
            os.close(r)
            os.dup2(w, 1)
            os.close(w)
            devnull = os.open(os.devnull, os.O_RDWR)
            os.dup2(devnull, 0)
            os.dup2(devnull, 2)
            signal.signal(signal.SIGPIPE, signal.SIG_DFL)
            os.initgroups(user, pw.pw_gid)
            os.setgid(pw.pw_gid)
            os.setuid(pw.pw_uid)
            os.execv(argv[0], argv)
        except BaseException:
            os._exit(127)
    os.close(w)
    out = b""
    deadline = time.monotonic() + timeout
    os.set_blocking(r, False)
    while time.monotonic() < deadline:
        try:
            b = os.read(r, 4096)
            if not b:
                break
            out += b
        except BlockingIOError:
            time.sleep(0.02)
    os.close(r)
    try:
        os.kill(pid, signal.SIGKILL)
    except ProcessLookupError:
        pass
    os.waitpid(pid, 0)
    return out.decode(errors="replace")


def kill_user_processes(uid, sig=signal.SIGKILL):
    """Kill every process whose real UID is `uid`. Returns how many were signalled."""
    n = 0
    me = os.getpid()
    for ent in os.listdir("/proc"):
        if not ent.isdigit() or int(ent) == me:
            continue
        try:
            with open(f"/proc/{ent}/status") as f:
                for line in f:
                    if line.startswith("Uid:"):
                        real = int(line.split()[1])
                        break
                else:
                    continue
            if real == uid:
                os.kill(int(ent), sig)
                n += 1
        except (FileNotFoundError, ProcessLookupError, PermissionError):
            continue
    return n


def count_user_processes(uid):
    n = 0
    for ent in os.listdir("/proc"):
        if not ent.isdigit():
            continue
        try:
            with open(f"/proc/{ent}/status") as f:
                for line in f:
                    if line.startswith("Uid:") and int(line.split()[1]) == uid:
                        n += 1
                        break
        except (FileNotFoundError, ProcessLookupError, PermissionError):
            continue
    return n


# ------------------------------------------------------------------ manifests
def manifest_path(level):
    return f"{MANIFEST_DIR}/L{level:02d}.json"


def load_manifest(level):
    try:
        with open(manifest_path(level)) as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def save_manifest(level, data):
    os.makedirs(MANIFEST_DIR, mode=0o700, exist_ok=True)
    tmp = manifest_path(level) + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f)
    os.chmod(tmp, 0o600)
    os.replace(tmp, manifest_path(level))


class LevelCtx:
    """What a level module sees when it provisions or is checked."""

    def __init__(self, level, instance, secrets):
        self.level = level
        self.instance = instance
        self.secrets = secrets or {}
        self.user = user_name(level)
        self.pw = pwd.getpwnam(self.user)
        self.uid = self.pw.pw_uid
        self.gid = self.pw.pw_gid
        self.home = self.pw.pw_dir
        self.files = []
        self.services = []

    @property
    def next_user(self):
        assert is_ladder(self.level), "practice exercises and variations have no next account"
        return user_name(self.level + 1)

    # -- identity helpers
    def uid_gid(self, owner, group):
        o = pwd.getpwnam(owner)
        return o.pw_uid, grp.getgrnam(group).gr_gid

    # -- deterministic data for this instance (same instance -> same files; new instance -> new data)
    def rng(self, tag):
        seed = hashlib.sha256(f"{self.secrets.get('own')}/{self.secrets.get('next')}/{tag}".encode()).digest()
        return random.Random(int.from_bytes(seed, "big"))

    ALPHA = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

    def fake_code(self, rng, n=32):
        """Looks like an access code, is not one."""
        return "".join(rng.choice(self.ALPHA) for _ in range(n))

    def words(self, rng, n):
        cons, vow = "bcdfghjklmnprstvwz", "aeiou"
        out = []
        for _ in range(n):
            out.append("".join(rng.choice(cons) + rng.choice(vow) for _ in range(rng.randrange(2, 5))) + rng.choice(["", "", "n", "r", "s"]))
        return out

    # -- system paths outside the learner's home (root-owned parents, tracked so reset/reprovision can undo them)
    def sys_write(self, path, data, owner, group, mode):
        assert path.startswith("/") and not path.startswith(self.home + "/")
        uid, gid = self.uid_gid(owner, group)
        safe_write("/", path[1:], data, uid, gid, mode, dir_owner=(0, 0))
        self.files.append({"path": path, "kind": "file", "mode": mode, "uid": uid, "gid": gid, "sys": True,
                           "sha256": hashlib.sha256(data if isinstance(data, bytes) else data.encode()).hexdigest()})

    def sys_dir(self, path, owner, group, mode, wipe=False):
        """Create (or reset) a directory outside the home. With wipe=True everything inside is removed first."""
        assert path.startswith("/") and not path.startswith(self.home + "/")
        uid, gid = self.uid_gid(owner, group)
        if wipe and os.path.isdir(path) and not os.path.islink(path):
            wipe_dir_contents(path)
        safe_mkdir("/", path[1:], uid, gid, mode, dir_owner=(0, 0))
        self.files.append({"path": path, "kind": "dir", "mode": mode, "uid": uid, "gid": gid, "sys": True})

    def sys_copy_binary(self, src, dest, owner, group, mode):
        with open(src, "rb") as f:
            data = f.read()
        if dest.startswith(self.home + "/"):
            self.write_file(dest, data, owner, group, mode)
        else:
            self.sys_write(dest, data, owner, group, mode)

    def cleanup_previous(self, old_manifest):
        """Remove system files that an earlier provisioning of this level created outside the home."""
        for f in (old_manifest or {}).get("files", []):
            if f.get("sys") and f["kind"] == "file":
                try:
                    st = os.lstat(f["path"])
                    if not os.path.isdir(f["path"]) or os.path.islink(f["path"]):
                        os.unlink(f["path"])
                except FileNotFoundError:
                    pass

    def run_as(self, user, argv, env=None, cwd=None, stdin=None, timeout=30):
        """Run a FIXED command line as `user` while provisioning (for example to build a git repository).
        The argv is written by the level module, never by a learner. Returns stdout text."""
        pw = pwd.getpwnam(user)
        e = {"HOME": pw.pw_dir, "PATH": "/usr/local/bin:/usr/bin:/bin", "LANG": "C.UTF-8", "USER": user, "LOGNAME": user}
        e.update(env or {})
        r = subprocess.run(argv, user=pw.pw_uid, group=pw.pw_gid, extra_groups=[], env=e, cwd=cwd or pw.pw_dir,
                           input=stdin, capture_output=True, timeout=timeout, text=True)
        if r.returncode != 0:
            raise RuntimeError(f"{argv[0]} failed ({r.returncode}): {r.stderr.strip()[:300]}")
        return r.stdout

    def make_ssh_key(self, for_user):
        """Create a fresh ed25519 key pair for `for_user`. The public half is written to the root-owned file
        sshd reads for that user (a learner cannot edit it); the private half is returned as text."""
        d = tempfile.mkdtemp(prefix="key-", dir=STATE_DIR)
        try:
            subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", f"shellladder {for_user}", "-f", f"{d}/k"],
                           check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            with open(f"{d}/k") as f:
                private = f.read()
            with open(f"{d}/k.pub") as f:
                public = f.read()
        finally:
            shutil.rmtree(d, ignore_errors=True)
        self.sys_write(f"/etc/ssh/ladder_keys/{for_user}", public, "root", "root", 0o644)
        return private

    def clean_temp(self, user=None):
        """Remove what a user (default: this level's user) left in the shared temporary directories.
        Never follows symlinks."""
        uid = uid_of(user) if user else self.uid
        for d in TEMP_DIRS:
            try:
                dfd = open_dir_nofollow(d)
            except OSError:
                continue
            try:
                with os.scandir(dfd) as it:
                    names = [e.name for e in it]
                for name in names:
                    try:
                        st = os.lstat(name, dir_fd=dfd)
                        if st.st_uid != uid:
                            continue
                        if stat.S_ISDIR(st.st_mode):
                            sub = os.open(name, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=dfd)
                            try:
                                if os.fstat(sub).st_uid != uid:
                                    continue
                                os.fchmod(sub, 0o700)
                                _wipe_fd(sub)
                            finally:
                                os.close(sub)
                            os.rmdir(name, dir_fd=dfd)
                        else:
                            os.unlink(name, dir_fd=dfd)
                    except (FileNotFoundError, NotADirectoryError):
                        continue
            finally:
                os.close(dfd)

    def reset_role_home(self, name):
        """Empty another account's home (a role terminal such as `bench`) and restore its skeleton files."""
        pw = pwd.getpwnam(name)
        wipe_dir_contents(pw.pw_dir)
        for entry in os.listdir(SKEL):
            src = os.path.join(SKEL, entry)
            if os.path.isfile(src) and not os.path.islink(src):
                with open(src, "rb") as f:
                    safe_write(pw.pw_dir, entry, f.read(), pw.pw_uid, pw.pw_gid, 0o644)
        self.clean_temp(name)

    def service(self, name, cfg, tls=False):
        self.services.append((name, cfg, tls))

    # -- provisioning primitives (all recorded in the manifest)
    def write_file(self, path, data, owner, group, mode, track=True):
        assert path.startswith(self.home + "/"), "level files must live under the level home"
        uid, gid = self.uid_gid(owner, group)
        rel = path[len(self.home) + 1:]
        safe_write(self.home, rel, data, uid, gid, mode)
        if track:
            self.files.append({
                "path": path, "kind": "file", "mode": mode, "uid": uid, "gid": gid,
                "sha256": hashlib.sha256(data if isinstance(data, bytes) else data.encode()).hexdigest(),
            })

    def make_dir(self, path, owner, group, mode, track=True):
        assert path.startswith(self.home + "/")
        uid, gid = self.uid_gid(owner, group)
        safe_mkdir(self.home, path[len(self.home) + 1:], uid, gid, mode)
        if track:
            self.files.append({"path": path, "kind": "dir", "mode": mode, "uid": uid, "gid": gid})

    # -- common per-level setup
    def common(self):
        own = self.secrets.get("own")
        if not own or not SECRET_RE.match(own):
            raise ValueError("missing or malformed own secret")
        # Linux account password (stdin only, never argv or env)
        import subprocess
        subprocess.run(["chpasswd"], input=f"{self.user}:{own}\n".encode(), check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.makedirs(PASS_DIR, mode=0o755, exist_ok=True)
        safe_write(PASS_DIR, self.user, own + "\n", self.uid, self.gid, 0o400)
        nxt = self.secrets.get("next")
        if nxt and SECRET_RE.match(nxt):
            npw = pwd.getpwnam(self.next_user)
            safe_write(PASS_DIR, self.next_user, nxt + "\n", npw.pw_uid, npw.pw_gid, 0o400)
        os.chown(self.home, self.uid, self.gid)
        os.chmod(self.home, 0o750)
        safe_mkdir(WORK_ROOT, self.user, self.uid, self.gid, 0o700)

    def restore_skeleton(self):
        for name in os.listdir(SKEL):
            src = os.path.join(SKEL, name)
            if os.path.isfile(src) and not os.path.islink(src):
                with open(src, "rb") as f:
                    safe_write(self.home, name, f.read(), self.uid, self.gid, 0o644)

    def finish(self):
        if self.services:
            import services  # late import: services needs this module
            for name, cfg, tls in self.services:
                services.ensure(name, cfg, tls)
        save_manifest(self.level, {
            "level": self.level, "instance": self.instance, "files": self.files,
            "provisioned_at": int(time.time()),
        })


def check(cid, label, category, status, detail=""):
    """category: infrastructure | restriction | learner | unknown. status: ok | fail | changed | unknown."""
    return {"id": cid, "label": label, "category": category, "status": status, "detail": detail}


def manifest_checks(ctx, manifest):
    """Compare files recorded at provisioning with what is on disk now. Never prints content."""
    out = []
    if not manifest:
        return [check("manifest", "Level was provisioned", "infrastructure", "fail",
                      "No provisioning record. The lab may have been rebuilt; the app will re-provision.")]
    for f in manifest["files"]:
        label = f"{f['kind']} {os.path.relpath(f['path'], ctx.home)} present with intended owner/mode"
        try:
            st = os.lstat(f["path"])
        except FileNotFoundError:
            out.append(check("file:" + f["path"], label, "learner", "changed",
                             "Missing now. If you did not delete it, use 'Reset this level'."))
            continue
        problems = []
        if (st.st_mode & 0o7777) != f["mode"]:
            problems.append("mode differs")
        if st.st_uid != f["uid"] or st.st_gid != f["gid"]:
            problems.append("owner/group differs")
        if f["kind"] == "file":
            try:
                if sha256_file_nofollow(f["path"]) != f["sha256"]:
                    problems.append("content differs")
            except OSError:
                problems.append("unreadable by agent")
        if problems:
            out.append(check("file:" + f["path"], label, "learner", "changed", "; ".join(problems)))
        else:
            out.append(check("file:" + f["path"], label, "infrastructure", "ok"))
    return out


def clear_dir_safely(path):
    if os.path.isdir(path) and not os.path.islink(path):
        wipe_dir_contents(path)


def disk_usage_ok(path="/", min_free_mb=100):
    st = shutil.disk_usage(path)
    return st.free // (1024 * 1024) >= min_free_mb


def std_scope(ctx, recreated=(), ended=(), kept=()):
    return {
        "recreated": [f"{ctx.home} (everything inside, including files you created)",
                      f"removed: files and folders owned by {ctx.user} in /tmp, /var/tmp and /dev/shm", *recreated],
        "ended": [f"all processes owned by {ctx.user}, including open terminals for this level", *ended],
        "kept": [f"/work/{ctx.user} (your persistent scratch directory)",
                 "your progress, hints used and completion records", "other levels", *kept],
    }


def common_checks(ctx, manifest, readable=(), extra=()):
    """Checks shared by every level: starting files, expected denials of the next level's data."""
    out = []
    for rel in readable:
        path = f"{ctx.home}/{rel}"
        r = probe_access(ctx.user, path, want_dir=os.path.isdir(path))
        out.append(check("readable:" + rel, f"{rel} can be opened by this level's user", "infrastructure",
                         "ok" if r == "ok" else ("changed" if r in ("ENOENT", "EACCES") else "unknown"),
                         "" if r == "ok" else f"open() as {ctx.user} failed: {r}"))
    out += manifest_checks(ctx, manifest)
    out += list(extra)
    # Ladder levels must not read the next level's data. Practice exercises and variations must not read the
    # ladder's data at all: their stand-in is rung01 (whose code is handed out only by level 0).
    nxt = user_name(ctx.level + 1) if is_ladder(ctx.level) else user_name(1)
    r = probe_access(ctx.user, f"{PASS_DIR}/{nxt}")
    if r == "EACCES":
        st, detail = "ok", "Denied, as designed."
    elif r == "ENOENT":
        st, detail = "ok", "Not created yet: that level is not unlocked, so there is nothing to read."
    else:
        st, detail = "fail", f"Unexpected result ({r}). A future credential may be exposed: this is a lab fault."
    out.append(check("deny_next_password", f"Expected denial: {ctx.user} cannot read the next level's password file",
                     "restriction", st, detail))
    try:
        pwd.getpwnam(nxt)
        r = probe_access(ctx.user, f"/home/{nxt}", want_dir=True)
        out.append(check("deny_next_home", f"Expected denial: {ctx.user} cannot enter {nxt}'s home",
                         "restriction", "ok" if r == "EACCES" else "fail",
                         "Denied, as designed." if r == "EACCES" else f"Unexpected result ({r})."))
    except KeyError:
        pass
    return out
