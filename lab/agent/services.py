"""Background services of the lab: sshd, cron and the per-level port services.

All of this is infrastructure owned by the root agent. A level asks for a service through
LevelCtx.service(); learners cannot start, stop or reconfigure them. If one dies, the watchdog
restarts it (that is repairing infrastructure, not an intentional weakness of a level).
"""
import hashlib
import json
import logging
import os
import signal
import socket
import subprocess
import sys
import time

import ladderlib as L

log = logging.getLogger("labd")
SVC_DIR = f"{L.STATE_DIR}/svc"
SVC_SCRIPT_DIR = "/opt/ladder/svc"
SVC_UID = 11800

INFRA = {
    "sshd": {"argv": ["/usr/sbin/sshd", "-D", "-e"], "port": 22, "pre": lambda: os.makedirs("/run/sshd", mode=0o755, exist_ok=True)},
    "cron": {"argv": ["/usr/sbin/cron", "-f"], "port": None, "pre": lambda: _rm("/run/crond.pid")},
}
procs = {}        # name -> Popen
svc_state = {}    # service name -> {"cfg_hash": str}


def _rm(p):
    try:
        os.unlink(p)
    except FileNotFoundError:
        pass


def _spawn(argv):
    return subprocess.Popen(argv, stdin=subprocess.DEVNULL, close_fds=True, start_new_session=True)


def start_infra():
    for name, spec in INFRA.items():
        spec["pre"]()
        procs[name] = _spawn(spec["argv"])
        log.info("started %s pid=%d", name, procs[name].pid)


def port_open(port, host="127.0.0.1", timeout=0.5):
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def _cfg_path(name):
    return f"{SVC_DIR}/{name}.json"


def _ensure_dir():
    os.makedirs(SVC_DIR, mode=0o700, exist_ok=True)
    os.chmod(SVC_DIR, 0o700)


def make_tls(name):
    """Self-signed certificate for a service, created once and kept in the root-only state dir."""
    _ensure_dir()
    crt, key = f"{SVC_DIR}/{name}.crt", f"{SVC_DIR}/{name}.key"
    if not (os.path.exists(crt) and os.path.exists(key)):
        subprocess.run(["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes",
                        "-keyout", key, "-out", crt, "-days", "3650", "-subj", "/CN=localhost",
                        "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1"],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.chmod(key, 0o600)
        os.chmod(crt, 0o600)
    return crt, key


def _script(cfg):
    """Which program serves this configuration. Level services use portsvc.py; a mission may name its own script (a file in /opt/ladder/svc)."""
    name = cfg.get("script", "portsvc.py")
    if "/" in name or not name.endswith(".py"):
        raise ValueError(f"bad service script {name!r}")
    return f"{SVC_SCRIPT_DIR}/{name}"


def _ports(cfg):
    """TCP ports to wait for. portsvc configs list them in `listeners`; a mission service lists them in `ports`."""
    return list(cfg["ports"]) if "ports" in cfg else [s["port"] for s in cfg["listeners"]]


def ensure(name, cfg, tls=False):
    """Make sure service `name` runs with exactly this configuration (restart when it changed or died)."""
    _ensure_dir()
    cfg = dict(cfg)
    cfg.update({"uid": SVC_UID, "gid": SVC_UID})
    if tls:
        cfg["cert"], cfg["key"] = make_tls(name)
    blob = json.dumps(cfg, sort_keys=True)
    h = hashlib.sha256(blob.encode()).hexdigest()
    p = procs.get(name)
    if p and p.poll() is None and svc_state.get(name, {}).get("cfg_hash") == h:
        return False
    stop(name)
    path = _cfg_path(name)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        os.write(fd, blob.encode())
    finally:
        os.close(fd)
    procs[name] = _spawn(["python3", "-I", _script(cfg), path])
    svc_state[name] = {"cfg_hash": h, "ports": _ports(cfg)}
    log.info("service %s started pid=%d ports=%s", name, procs[name].pid, svc_state[name]["ports"])
    _wait_listening(name, svc_state[name]["ports"])
    return True


def _wait_listening(name, ports, seconds=8.0):
    """A level is only 'ready' once its ports answer; otherwise the first learner command can race the start-up."""
    deadline = time.monotonic() + seconds
    pending = list(ports)
    while pending and time.monotonic() < deadline:
        pending = [p for p in pending if not port_open(p, timeout=0.3)]
        if pending:
            time.sleep(0.1)
    if pending:
        log.warning("service %s: ports %s not listening after %.0f s", name, pending, seconds)


def stop(name):
    p = procs.pop(name, None)
    if p and p.poll() is None:
        p.terminate()
        try:
            p.wait(3)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()
    svc_state.pop(name, None)


def restore():
    """After a lab restart: start every service whose configuration was saved earlier."""
    try:
        names = [f[:-5] for f in os.listdir(SVC_DIR) if f.endswith(".json")]
    except FileNotFoundError:
        return
    for name in names:
        try:
            with open(_cfg_path(name)) as f:
                cfg = json.load(f)
            cfg.pop("uid", None); cfg.pop("gid", None); cfg.pop("cert", None); cfg.pop("key", None)
            ensure(name, cfg, tls=os.path.exists(f"{SVC_DIR}/{name}.crt"))
        except Exception:  # noqa: BLE001
            log.exception("could not restore service %s", name)


def watchdog():
    for name, spec in INFRA.items():
        p = procs.get(name)
        if p is not None and p.poll() is not None:
            log.warning("%s exited (%s); restarting", name, p.returncode)
            spec["pre"]()
            procs[name] = _spawn(spec["argv"])
    for name in list(svc_state):
        p = procs.get(name)
        if p is not None and p.poll() is not None:
            log.warning("service %s exited (%s); restarting", name, p.returncode)
            svc_state.pop(name, None)
            try:
                with open(_cfg_path(name)) as f:
                    cfg = json.load(f)
                cfg.pop("uid", None); cfg.pop("gid", None)
                p2 = _spawn(["python3", "-I", _script(cfg), _cfg_path(name)])
                procs[name] = p2
                svc_state[name] = {"cfg_hash": hashlib.sha256(json.dumps(
                    {**cfg}, sort_keys=True).encode()).hexdigest(), "ports": _ports(cfg)}
            except Exception:  # noqa: BLE001
                log.exception("restart of %s failed", name)


def stop_all():
    victims = [procs.pop(name) for name in list(procs)]
    for p in victims:
        if p.poll() is None:
            try:
                p.send_signal(signal.SIGTERM)
            except ProcessLookupError:
                pass
    deadline = time.monotonic() + 3
    for p in victims:
        try:
            p.wait(max(0.05, deadline - time.monotonic()))
        except subprocess.TimeoutExpired:
            p.kill()


def infra_checks():
    out = []
    p = procs.get("sshd")
    ok = bool(p and p.poll() is None) and port_open(22)
    out.append(L.check("sshd", "SSH server is listening on 127.0.0.1:22", "infrastructure", "ok" if ok else "fail",
                       "" if ok else "sshd is not accepting connections inside the lab."))
    p = procs.get("cron")
    ok = bool(p and p.poll() is None)
    out.append(L.check("cron", "Scheduler (cron) is running", "infrastructure", "ok" if ok else "fail",
                       "" if ok else "cron is not running; scheduled jobs will not fire."))
    return out


def service_check(name, label):
    st = svc_state.get(name)
    p = procs.get(name)
    if not st or not p or p.poll() is not None:
        return L.check("svc:" + name, label, "infrastructure", "fail", "The service process is not running.")
    bad = [port for port in st["ports"] if not port_open(port)]
    return L.check("svc:" + name, label, "infrastructure", "ok" if not bad else "fail",
                   "" if not bad else f"Not accepting connections on port(s) {', '.join(map(str, bad))}.")
