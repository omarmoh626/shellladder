"""E03 -- Joiner, mover, leaver. Group-based access to shared folders, for fictional people of a fictional clinic.

Phase 1 (investigate, the mission account ex03): read the ticket, look at the real groups and shares, write down who is in what now and
what the end state must be. `mission-check investigate` then opens the second terminal.
Phase 2 (remediate, a SEPARATE administrator account ex03adm): the one validated tool `ladm` changes memberships, locks and expires an
account and ends sessions. The mission account itself never receives administrative access.
Each person has a small program already running as them (a "session probe") that reports every second which shares it can reach: that
is how an existing session differs from a fresh login (a process keeps the groups it started with)."""
import grp
import os
import pwd
import re
import subprocess
import time

import ladderlib as L
import missionkit as K
from ladderlib import common_checks, std_scope

NUMBER = 303
TITLE = "E03 joiner, mover, leaver"
FINAL_PHASE = ""
ROLES = {"target": None, "admin": "ex03adm"}
GATES = {"admin": K.gate_for("admin")}
PROCESS_USERS = K.JML_PEOPLE
TOP = "/srv/clinic/e03"
PROBE = f"{TOP}/session-probe.py"
ADMIN_HOME = "/home/ex03adm"
PHASE_DONE_NOTE = " The administrator terminal (second terminal) is now open: run  ladm help  there."
ENV = {"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "LANG": "C"}

PROBE_SOURCE = '''#!/usr/bin/python3
"""Session probe (E03). Started once for each person when the lab was prepared, as that person, with the groups that person had at that
moment. Every second it rewrites its log with the groups this very process holds and which shares it can reach. It never changes."""
import grp, os, sys, time
log = sys.argv[1]
me = os.getpid()
started = time.strftime("%H:%M:%S")
shares = ["pharmacy", "nursing", "helpdesk", "records", "facilities"]
while True:
    held = []
    for g in sorted(os.getgroups()):
        try:
            held.append(grp.getgrgid(g).gr_name)
        except KeyError:
            held.append(str(g))
    reach = []
    for s in shares:
        p = "/srv/clinic/e03/" + s
        reach.append("%s:%s" % (s, ("read " if os.access(p + "/README.txt", os.R_OK) else "- ") + ("write" if os.access(p + "/README.txt", os.W_OK) else "-")))
    text = ("session probe  pid=%d  started=%s\\n"
            "groups this process holds (fixed when it started): %s\\n"
            "last check %s:  %s\\n") % (me, started, ", ".join(held), time.strftime("%H:%M:%S"), "  ".join(reach))
    fd = os.open(log, os.O_WRONLY)
    os.pwrite(fd, text.encode(), 0)
    os.ftruncate(fd, len(text))
    os.close(fd)
    time.sleep(1)
'''


def tool(argv, stdin=None):
    r = subprocess.run(argv, env=ENV, input=stdin, capture_output=True, timeout=20, text=True, cwd="/")
    if r.returncode != 0:
        raise RuntimeError(f"{argv[0]} failed ({r.returncode}): {r.stderr.strip()[:200]}")
    return r.stdout


def scenario(r):
    people = list(K.JML_PEOPLE)
    r.shuffle(people)
    j, m, l = people[:3]
    home = K.JML_HOME_DEPT
    old = home[m]
    new = r.choice([d for d in K.JML_DEPTS if d != old])
    kept = r.choice([d for d in K.JML_DEPTS if d not in (old, new)])
    l_extra = r.choice([d for d in K.JML_DEPTS if d != home[l]])
    initial = {p: {home[p]} for p in K.JML_PEOPLE}
    initial[j] = set()
    initial[m] = {old, kept}
    initial[l] = {home[l], l_extra}
    final = {p: set(s) for p, s in initial.items()}
    final[j] = {home[j]}
    final[m] = {new, kept}
    final[l] = set()
    return {"joiner": j, "mover": m, "leaver": l, "old": old, "new": new, "kept": kept, "l_extra": l_extra,
            "initial": {p: sorted(s) for p, s in initial.items()}, "final": {p: sorted(s) for p, s in final.items()}}


def start_probe(person, log):
    pw = pwd.getpwnam(person)
    gids = [g for g in os.getgrouplist(person, pw.pw_gid)]
    subprocess.run(["/usr/bin/setsid", "-f", "/usr/bin/python3", PROBE, log], user=pw.pw_uid, group=pw.pw_gid, extra_groups=gids,
                   env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8", "HOME": "/"}, cwd="/", stdin=subprocess.DEVNULL,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10, check=True)


def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("e03")
    for p in K.JML_PEOPLE:                                   # sessions of an earlier attempt
        L.kill_user_processes(L.uid_of(p))
    sc = scenario(r)
    # accounts: real memberships, a usable (random, never shown) password so that locking means something, no expiry
    for d in K.JML_DEPTS:
        who = ",".join(sorted(p for p in K.JML_PEOPLE if d in sc["initial"][p]))
        tool(["/usr/bin/gpasswd", "-M", who, f"jml-{d}"])
    hashes = []
    for p in K.JML_PEOPLE:
        h = tool(["/usr/bin/openssl", "passwd", "-6", "-stdin"], stdin=os.urandom(24).hex() + "\n").strip()
        hashes.append(f"{p}:{h}")
        tool(["/usr/bin/chage", "-E", "-1", p])
    tool(["/usr/sbin/chpasswd", "-e"], stdin="\n".join(hashes) + "\n")
    # shares and the probe
    ctx.sys_dir("/srv/clinic", "root", "root", 0o755)
    ctx.sys_dir(TOP, "root", "root", 0o755, wipe=True)
    for d in K.JML_DEPTS:
        ctx.sys_dir(f"{TOP}/{d}", "root", f"jml-{d}", 0o2770)
        ctx.sys_write(f"{TOP}/{d}/README.txt", f"Shared folder of the {d} team (fictional). Members of the group jml-{d} may read and write here.\n",
                      "root", f"jml-{d}", 0o660)
    ctx.sys_write(PROBE, PROBE_SOURCE, "root", "root", 0o644)
    ctx.sys_dir(f"{TOP}/sessions", "root", "root", 0o755)
    for p in K.JML_PEOPLE:
        ctx.sys_write(f"{TOP}/sessions/{p}.log", "starting ...\n", p, p, 0o644)
    for p in K.JML_PEOPLE:
        start_probe(p, f"{TOP}/sessions/{p}.log")
    probes = {}
    deadline = time.monotonic() + 4
    while time.monotonic() < deadline and len(probes) < len(K.JML_PEOPLE):
        for p in K.JML_PEOPLE:
            if p not in probes:
                got = K.procs_of(L.uid_of(p))
                if got:
                    probes[p] = [got[0][0], got[0][1]]
        time.sleep(0.1)
    # the administrator account's own home starts clean each time
    ctx.sys_dir(ADMIN_HOME, "ex03adm", "ex03adm", 0o750, wipe=True)
    ctx.sys_write(f"{ADMIN_HOME}/ADMIN.txt",
                  "Administrator terminal for mission E03 (the ticket and the checker are in the first terminal).\n\n"
                  "You have exactly one administrative tool here:   ladm help\n"
                  "It can change group memberships, lock and expire the eight fictional accounts and end their sessions. It cannot name\n"
                  "any other account or group. Look at the ticket in the first terminal to decide WHAT to change.\n"
                  "When you are done, go back to the first terminal and run  mission-check.\n", "ex03adm", "ex03adm", 0o640)
    j, m, l = sc["joiner"], sc["mover"], sc["leaver"]
    home = K.JML_HOME_DEPT
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   "Ticket HR-2291 (fictional): three changes to make today to the clinic's shared folders in /srv/clinic/e03\n\n"
                   f"  JOINER  {j} starts today in {home[j]}. They get the {home[j]} share and nothing else.\n"
                   f"  MOVER   {m} moves from {sc['old']} to {sc['new']}. They keep the {sc['kept']} share they cover on Fridays: leave that one alone.\n"
                   f"  LEAVER  {l} leaves the clinic today. All their access ends, the account cannot be used again, and nothing of theirs keeps running.\n\n"
                   "Everybody else must notice nothing: no access gained or lost, nobody logged out.\n\n"
                   "How it works (the same four steps as a real change):\n"
                   "  1. INVESTIGATE (this terminal). Each share is a folder owned by the group jml-<team>. Find out who is in which group right now\n"
                   "     (getent group jml-pharmacy,  sudo -u jml_boris id,  ls -ld /srv/clinic/e03/*). Every person also has a small\n"
                   "     program already running as them; its log is /srv/clinic/e03/sessions/<person>.log.\n"
                   "     Write ~/plan.txt with one line per change, exactly like this (group names, comma separated, or none):\n"
                   "        joiner NAME: now=... after=...\n"
                   "        mover NAME: now=... after=...\n"
                   "        leaver NAME: now=... after=...\n"
                   "     Then run:   mission-check investigate      When it passes, the second terminal (administrator) opens.\n"
                   "  2. REMEDIATE (second terminal, account ex03adm). Run  ladm help  there. Make the three changes, and make sure that\n"
                   "     what you changed really takes effect for the people it concerns.\n"
                   "  3. VERIFY (either terminal). Act as people:  sudo -u jml_hana cat /srv/clinic/e03/records/README.txt\n"
                   "     (your account may run only id, ls, cat, test, touch and tee as the eight fictional people). Compare an EXISTING session (the\n"
                   "     probe logs, ps, grep Groups /proc/PID/status) with a NEW one (sudo -u PERSON id).\n"
                   "  4. WRITE ~/sessions.txt, then run  mission-check :\n"
                   "        joiner: yes|no     can the joiner's session that was ALREADY running before the change use the new share right after you add them?\n"
                   "        mover: yes|no      can the mover's already-running session still use the old share right after you remove them?\n"
                   "        leaver: yes|no     is the leaver's already-running session still running right after you lock the account and remove their groups?\n"
                   "        because: one or two sentences saying why (what is fixed when a process starts)\n"
                   "        entra: one or two sentences: how is this different from groups in Active Directory or Microsoft Entra ID?\n"
                   "Linux groups here are local, per machine, kept in /etc/group. The 'because' and 'entra' lines are checked by length and vocabulary only.\n"
                   "Do not use chmod 777 or similar: you could not anyway, the shares belong to root.\n", ctx.user, ctx.user, 0o640)
    K.write_truth(ctx, {"scenario": sc, "probes": probes})


# ------------------------------------------------------------------ checker
def groups_of(person):
    return {g for g in K.JML_GROUPS if person in grp.getgrnam(g).gr_mem}


def shadow(person):
    with open("/etc/shadow") as f:
        for line in f:
            p = line.rstrip("\n").split(":")
            if p[0] == person:
                return p
    return None


def locked(person):
    row = shadow(person)
    return bool(row and row[1].startswith("!"))


def expired(person):
    row = shadow(person)
    if not row or len(row) < 8 or row[7] == "":
        return False
    return int(row[7]) <= int(time.time() // 86400)


def parse_groups(text):
    text = text.strip().lower()
    if text in ("none", "nothing", "-", ""):
        return set()
    return {x for x in re.split(r"[\s,]+", text) if x}


def verify(v, phase):
    d = v.data["scenario"]
    j, m, l = d["joiner"], d["mover"], d["leaver"]
    if phase == "investigate":
        plan = v.read(f"{v.home}/plan.txt")
        v.check("~/plan.txt exists", plan is not None, "Write one line per change, as shown in the ticket.")
        rows = {}
        for role in ("joiner", "mover", "leaver"):
            mm = re.search(rf"^\s*{role}\s+([a-z_]+)\s*:\s*now\s*=\s*(\S*)\s+after\s*=\s*(\S*)\s*$", plan or "", re.M | re.I)
            rows[role] = mm
        for role, who in (("joiner", j), ("mover", m), ("leaver", l)):
            mm = rows[role]
            v.check(f"plan: the {role} line names the right person", bool(mm) and mm.group(1).lower() == who,
                    f"Use the form  {role} NAME: now=... after=...  and the person the ticket names.")
            if not mm or mm.group(1).lower() != who:
                continue
            v.check(f"plan: the {role}'s groups right now are written down correctly", parse_groups(mm.group(2)) == {f"jml-{x}" for x in d["initial"][who]},
                    "Look at the real groups: getent group jml-NAME, or id as that person.")
            v.check(f"plan: the {role}'s groups after the change are right (as the ticket says)", parse_groups(mm.group(3)) == {f"jml-{x}" for x in d["final"][who]},
                    "Re-read the ticket: what must they have, what must they keep, what must go?")
        if all(ok for _, ok, _ in v.results):
            v.open_gate("admin")
        return
    # ---- final phase
    v.check("the investigation phase has passed (the administrator terminal was opened)", os.path.exists(K.gate_path(v.n, "admin")),
            "Run  mission-check investigate  first.")
    final = {p: {f"jml-{x}" for x in s} for p, s in d["final"].items()}
    by = [p for p in K.JML_PEOPLE if p not in (j, m, l)]
    v.check("the joiner is in the right group and no other", groups_of(j) == final[j], f"{j} is now in: {sorted(groups_of(j)) or 'no group'}")
    v.check("the mover is in the new group, still in the one they keep, and no longer in the old one", groups_of(m) == final[m],
            f"{m} is now in: {sorted(groups_of(m)) or 'no group'}")
    v.check("the leaver is in no department group any more", groups_of(l) == set(), f"{l} is still in: {sorted(groups_of(l))}")
    v.check("everybody else is exactly where they were", all(groups_of(p) == {f"jml-{x}" for x in d["initial"][p]} for p in by),
            "; ".join(f"{p}: {sorted(groups_of(p))}" for p in by if groups_of(p) != {f"jml-{x}" for x in d["initial"][p]}))
    bad = []
    for p in K.JML_PEOPLE:
        for dept in K.JML_DEPTS:
            f = f"{'/srv/clinic/e03'}/{dept}/README.txt"
            want = f"jml-{dept}" in final[p]
            got_r, got_w = v.can(p, f, "r"), v.can(p, f, "w")
            if got_r != want or got_w != want:
                bad.append(f"{p} on {dept}: should be {'allowed' if want else 'refused'}, is {'allowed' if got_r else 'refused'}")
    v.check("a fresh session of each of the eight people reaches exactly the shares it should (read and write)", not bad, "\n".join(bad[:5]))
    v.check("the leaver's password is locked", locked(l), "A locked password stops password logins only (see the next item).")
    v.check("the leaver's account is expired, so no new session of any kind can start (an expiry date applies to every login method)", expired(l),
            "chage -E 0 sets an expiry in the past.")
    others = [p for p in K.JML_PEOPLE if p != l]
    v.check("nobody else was locked or expired", not any(locked(p) or expired(p) for p in others),
            ", ".join(p for p in others if locked(p) or expired(p)))
    # sessions that were already running
    old_groups = {f"jml-{x}" for x in d["initial"][m]} - final[m]
    mgids = {grp.getgrnam(g).gr_gid for g in old_groups}
    mover_procs = K.procs_of(L.uid_of(m))
    stale = [p for p in mover_procs if mgids & set(p[2])]
    v.check("the mover has no running session that still holds the old group", not stale,
            "A session started before the change keeps the groups it started with. What ends a session?" if stale else "")
    v.check("the leaver has no running processes at all", not K.procs_of(L.uid_of(l)),
            "Locking an account does not end sessions that are already running.")
    gone = [p for p in by if v.data["probes"].get(p) and [x for x in K.procs_of(L.uid_of(p)) if [x[0], x[1]] == v.data["probes"][p]] == []]
    v.check("nobody else was logged out (the other people's running sessions are the same ones as before)", not gone, ", ".join(gone))
    # what was written about sessions
    text = v.read(f"{v.home}/sessions.txt")
    v.check("~/sessions.txt exists", text is not None, "See step 4 of the ticket.")
    text = text or ""
    for key, want, why in (("joiner", "no", "A running process keeps the groups it started with; a new group reaches it only in a NEW session."),
                           ("mover", "yes", "A running process keeps its old groups until it ends."),
                           ("leaver", "yes", "Locking or expiring an account stops NEW logins; it does not end processes that are already running.")):
        mm = re.search(rf"^\s*{key}\s*:\s*(yes|no)\b", text, re.M | re.I)
        v.check(f"sessions.txt: the {key} answer is right", bool(mm) and mm.group(1).lower() == want,
                "Look at the probe logs and at `sudo -u PERSON id`. " + (why if mm else "Write  " + key + ": yes  or  " + key + ": no"))
    bec = re.search(r"^\s*because\s*:\s*(.+)$", text, re.M | re.I)
    b = bec.group(1) if bec else ""
    v.check("sessions.txt: 'because' says why (at least 60 characters, mentions groups and login/session/start; a vocabulary check, not a judgement)",
            len(b) >= 60 and re.search(r"\bgroups?\b", b, re.I) and re.search(r"log ?in|logged|credential|started|start of|new session|supplementary|fresh", b, re.I),
            "Say what is fixed when a process (a login) starts, and when a change of groups is seen.")
    ent = re.search(r"^\s*entra\s*:\s*(.+)$", text, re.M | re.I)
    e = ent.group(1) if ent else ""
    v.check("sessions.txt: 'entra' compares with Active Directory or Entra ID (at least 80 characters, a vocabulary check)",
            len(e) >= 80 and re.search(r"entra|active directory|\bAD\b|azure", e, re.I) and re.search(r"local|this machine|/etc/group|one machine|each machine|per machine|central|directory|tenant|domain|cloud|sync", e, re.I),
            "Where are the groups kept in each case, and who manages them?")


def scope(ctx):
    return std_scope(ctx, recreated=["~/QUESTION.txt, the shares in /srv/clinic/e03 and the session probes (restarted), the group memberships, password states and expiry of the eight "
                                     "jml_* accounts, and the administrator account's home (/home/ex03adm)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["QUESTION.txt"])
