"""E08 -- process and socket troubleshooting. A small clinic-queue service should answer on 127.0.0.1:7101 and does not; a second
service (lookup, 7102) is healthy and must not be disturbed. Three different faults, chosen per instance: the queue listens on the
wrong port because of its configuration, the queue crashed at start because of a bad path in its configuration, or an old program
holds the port. The learner finds the facts with ps, ss and the log, repairs the real cause, and the checker connects to the real
endpoints and looks at the real processes. The services run as the learner's own account, so the learner can restart them."""
import hashlib
import os
import re
import time

import missionkit as K
from ladderlib import common_checks, std_scope

NUMBER = 308
TITLE = "E08 process and socket troubleshooting"
FINAL_PHASE = ""
ROLES = {"target": None}
QUEUE_PORT, LOOKUP_PORT, WRONG_PORT = 7101, 7102, 7111

QUEUE = '''#!/usr/bin/env python3
"""clinic-queue: hands out ticket numbers. Settings come from queue.conf (port, data) in the same folder."""
import os
import socket
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
conf = {}
for line in open(os.path.join(HERE, "queue.conf")):
    if "=" in line and not line.lstrip().startswith("#"):
        key, value = line.split("=", 1)
        conf[key.strip()] = value.strip()
port = int(conf["port"])
try:
    ticket = int(open(conf["data"]).read().split()[0])
except OSError as e:
    print(f"queue: cannot read the data file {conf['data']}: {e.strerror}", file=sys.stderr)
    sys.exit(1)
srv = socket.socket()
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
try:
    srv.bind(("127.0.0.1", port))
except OSError as e:
    print(f"queue: cannot listen on port {port}: {e.strerror}", file=sys.stderr)
    sys.exit(1)
srv.listen(5)
print(f"queue: listening on 127.0.0.1:{port}, next ticket {ticket}", flush=True)
while True:
    client, _ = srv.accept()
    client.sendall(f"CLINIC-QUEUE ready ticket={ticket}\\n".encode())
    client.close()
    ticket += 1
'''

LOOKUP = '''#!/usr/bin/env python3
"""clinic-lookup: answers lookups for the front desk on 127.0.0.1:7102. It is busy all day: do not restart it without a reason."""
import socket

srv = socket.socket()
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(("127.0.0.1", 7102))
srv.listen(5)
print("lookup: listening on 127.0.0.1:7102", flush=True)
while True:
    client, _ = srv.accept()
    client.sendall(b"CLINIC-LOOKUP ready\\n")
    client.close()
'''

OLD_QUEUE = '''#!/usr/bin/env python3
"""old-queue: the retired ticket service from the previous system. It should not be running any more."""
import socket

srv = socket.socket()
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(("127.0.0.1", 7101))
srv.listen(5)
print("old-queue: listening on 127.0.0.1:7101", flush=True)
while True:
    client, _ = srv.accept()
    client.sendall(b"OLD-QUEUE retired: this service was replaced\\n")
    client.close()
'''

START = '''#!/bin/sh
# start.sh NAME   -- start ~/svc/NAME.py in the background; its messages go to ~/svc/NAME.log
[ -f "$HOME/svc/$1.py" ] || { echo "start.sh: no such service: $1" >&2; exit 1; }
cd "$HOME/svc" || exit 1
setsid python3 "$1.py" >> "$1.log" 2>&1 < /dev/null &
echo "started $1 (pid $!)"
'''


def launch(ctx, name):
    """Start ~/svc/NAME.py as the learner's account, detached, and return its pid."""
    out = ctx.run_as(ctx.user, ["/bin/sh", "-c", f'cd "$HOME/svc" && setsid python3 {name}.py >> {name}.log 2>&1 < /dev/null & echo $!'], timeout=10)
    return int(out.strip().splitlines()[-1])


def starttime(pid):
    try:
        with open(f"/proc/{pid}/stat") as f:
            return f.read().rsplit(")", 1)[1].split()[19]
    except (OSError, IndexError):
        return None


def learner_listener(v, port):
    """pid of the learner's own process that listens on `port`, as the learner sees it with `ss -ltnp`. The lab does not run
    with CAP_SYS_PTRACE, so root cannot read another user's /proc/PID/fd or /proc/PID/cwd; the learner's own view is the one that matters."""
    rc, out, _ = v.run_as(v.user, ["/usr/bin/ss", "-H", "-ltnp"], timeout=10)
    for line in out.splitlines():
        f = line.split()
        if len(f) >= 4 and f[3].rsplit(":", 1)[-1] == str(port):
            m = re.search(r"pid=(\d+)", line)
            return int(m.group(1)) if m else None
    return None


def banner(port, timeout=1.5):
    import socket
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=timeout) as s:
            s.settimeout(timeout)
            return s.recv(200).decode("utf-8", "replace").strip()
    except OSError:
        return None


def wait_listen(port, seconds=4.0):
    """Wait until something accepts connections on 127.0.0.1:port."""
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if banner(port, timeout=0.5) is not None:
            return True
        time.sleep(0.1)
    return False


def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("e08")
    variant = r.choice(["wrong-port", "bad-path", "squatter"])
    home = ctx.home
    ctx.make_dir(f"{home}/svc", ctx.user, ctx.user, 0o750)
    for name, text, mode in (("queue.py", QUEUE, 0o640), ("lookup.py", LOOKUP, 0o640), ("old-queue.py", OLD_QUEUE, 0o640), ("start.sh", START, 0o750)):
        ctx.write_file(f"{home}/svc/{name}", text, ctx.user, ctx.user, mode)
    data = f"{home}/svc/queue.dat"
    ctx.write_file(data, f"{1000 + r.randrange(0, 800)}\n", ctx.user, ctx.user, 0o640)
    port = WRONG_PORT if variant == "wrong-port" else QUEUE_PORT
    path = f"{home}/svc/queue.dta" if variant == "bad-path" else data
    ctx.write_file(f"{home}/svc/queue.conf", f"# clinic-queue settings\nport = {port}\ndata = {path}\n", ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{home}/QUESTION.txt",
                   "Two small clinic services run as your own account, from ~/svc:\n"
                   "   clinic-queue   hands out ticket numbers; clients expect it on 127.0.0.1 port 7101\n"
                   "   clinic-lookup  answers the front desk on 127.0.0.1 port 7102; it is healthy and busy: leave it running as it is\n"
                   "Try them: `nc 127.0.0.1 7101` and `nc 127.0.0.1 7102` (each prints one line). The queue is not right.\n\n"
                   "Find out what is really wrong (look at the processes, the listening ports, the log files in ~/svc and the settings), restore the\n"
                   "real clinic-queue on port 7101 and make sure what you leave behind is what a restart would give again.\n"
                   "Rules: do not edit the .py files or start.sh. Do not stop or restart clinic-lookup. Do not leave stray copies running.\n"
                   "Helpers: ~/svc/start.sh NAME starts ~/svc/NAME.py in the background. If the lab container itself restarts, the\n"
                   "services stop: use 'Reset this level' to get the starting situation back.\n"
                   "When done, run:   mission-check\n", ctx.user, ctx.user, 0o640)
    # the situation, started for real
    lookup_pid = launch(ctx, "lookup")
    if variant == "wrong-port":
        launch(ctx, "queue")
        wait_listen(WRONG_PORT)
    elif variant == "bad-path":
        launch(ctx, "queue")                                        # exits at once: the log says why
    else:
        launch(ctx, "old-queue")
        wait_listen(QUEUE_PORT)
        launch(ctx, "queue")                                        # exits at once: the log says the port is taken
    wait_listen(LOOKUP_PORT)
    time.sleep(0.5)
    shas = {n: hashlib.sha256(t.encode()).hexdigest() for n, t in (("queue.py", QUEUE), ("lookup.py", LOOKUP), ("old-queue.py", OLD_QUEUE), ("start.sh", START))}
    K.write_truth(ctx, {"variant": variant, "lookup_pid": lookup_pid, "lookup_start": starttime(lookup_pid), "shas": shas})


def user_procs(uid):
    out = []
    for ent in os.listdir("/proc"):
        if not ent.isdigit():
            continue
        try:
            with open(f"/proc/{ent}/status") as f:
                real = next(int(l.split()[1]) for l in f if l.startswith("Uid:"))
            if real != uid:
                continue
            with open(f"/proc/{ent}/cmdline", "rb") as f:
                argv = f.read().split(b"\0")
            with open(f"/proc/{ent}/stat") as f:
                state = f.read().rsplit(")", 1)[1].split()[0]
            if state == "Z":
                continue
            out.append((int(ent), [a.decode("utf-8", "replace") for a in argv if a]))
        except (OSError, StopIteration):
            continue
    return out


def verify(v, phase):
    home = v.home
    d = v.data
    import pwd
    uid = pwd.getpwnam(v.user).pw_uid
    b = banner(QUEUE_PORT)
    v.check("port 7101 answers with the clinic-queue banner", b is not None and b.startswith("CLINIC-QUEUE ready"),
            "connect to 127.0.0.1:7101 and read the line it prints" + (f" (it says: {b[:50]})" if b else " (nothing answers)"))
    pid = learner_listener(v, QUEUE_PORT)
    argv = []
    cwd, owner = "", -1
    if pid:
        try:
            with open(f"/proc/{pid}/cmdline", "rb") as f:
                argv = [a.decode() for a in f.read().split(b"\0") if a]
            with open(f"/proc/{pid}/status") as f:
                owner = next(int(l.split()[1]) for l in f if l.startswith("Uid:"))
            rc, out, _ = v.run_as(v.user, ["/usr/bin/readlink", f"/proc/{pid}/cwd"], timeout=10)
            cwd = out.strip() if rc == 0 else ""
        except (OSError, StopIteration):
            cwd, owner = "", -1
    script = os.path.normpath(os.path.join(cwd, argv[-1])) if argv else ""
    real = len(argv) >= 2 and os.path.basename(argv[0]).startswith("python") and script == f"{home}/svc/queue.py" and owner == uid
    v.check("what listens on 7101 is the real clinic-queue (python running ~/svc/queue.py, as you)", real,
            "A different program (or nothing) holds the port." if pid else "nothing is listening")
    conf = v.read(f"{home}/svc/queue.conf") or ""
    kv = {k.strip(): val.strip() for k, val in (l.split("=", 1) for l in conf.splitlines() if "=" in l and not l.lstrip().startswith("#"))}
    data_ok = bool(kv.get("data")) and v.read(kv["data"]) is not None
    v.check("queue.conf says port 7101 and names a data file that can be read (so a restart gives the same result)", kv.get("port") == str(QUEUE_PORT) and data_ok,
            "What the service reads at start decides what a restart does.")
    lb = banner(LOOKUP_PORT)
    lp = d["lookup_pid"]
    same = os.path.exists(f"/proc/{lp}") and starttime(lp) == d["lookup_start"]
    v.check("clinic-lookup still answers on 7102", lb is not None and lb.startswith("CLINIC-LOOKUP ready"))
    v.check("and it is the same process that was running when you started (it was not restarted)", same, "A healthy service you restarted is a change nobody asked for.")
    procs = user_procs(uid)
    py = [(p, a) for p, a in procs if len(a) >= 2 and os.path.basename(a[0]).startswith("python")]    # an editor that has queue.py open is not a service
    queues = [p for p, a in py if os.path.basename(a[-1]) == "queue.py"]
    olds = [p for p, a in py if os.path.basename(a[-1]) == "old-queue.py"]
    v.check("exactly one clinic-queue process is running", len(queues) == 1, f"{len(queues)} running")
    v.check("the retired old-queue program is not running", not olds, f"{len(olds)} running")
    unchanged = all(v.sha(f"{home}/svc/{n}") == s for n, s in d["shas"].items())
    v.check("queue.py, lookup.py, old-queue.py and start.sh are unchanged (the repair is in the settings and the processes, not the code)", unchanged)


def scope(ctx):
    return std_scope(ctx, recreated=["~/svc (the settings, data and logs come back), and the starting situation: the lookup service is started again; the queue's fault is set up again"],
                     ended=["every process of this mission, including the services you started"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["QUESTION.txt", "svc/queue.conf", "svc/queue.py"])
