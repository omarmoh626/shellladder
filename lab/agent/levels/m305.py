"""E05 -- Scoped administration. The fictional help desk holds a lazy, far too broad sudo rule ("ALL commands as ANY user"). The learner
replaces it with a narrow one: named people only, one service account, one fixed program with its arguments written out.

Phase 1 (investigate, the mission account ex05): read real `sudo -l -U` extracts and say who has too much and why it matters.
`mission-check investigate` then opens the second terminal.
Phase 2 (remediate, a SEPARATE administrator account ex05adm): the validated tool `ladm` tests rules (sudo -l, never running anything) and
installs a rule file after parsing it with a strict grammar and re-rendering it. The mission account itself never receives administrative
access, and no learner account can act as the help-desk people, so even the broad rule cannot be used by anyone in the lab.
The checker evaluates the installed rules with the real `sudo -l -U ...` and runs the permitted operations for real as the help-desk people."""
import os
import re
import subprocess

import ladderlib as L
import missionkit as K
from ladderlib import common_checks, std_scope

NUMBER = 305
TITLE = "E05 scoped administration"
FINAL_PHASE = ""
ROLES = {"target": None, "admin": "ex05adm"}
GATES = {"admin": K.gate_for("admin")}
ADMIN_HOME = "/home/ex05adm"
BIN = K.SC_BIN
PROG = f"{BIN}/clinic-maint"
LOGDIR = "/var/log/clinic"
TOP = "/srv/clinic/e05"
ENV = {"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "LANG": "C"}
SAFE_OPS = ["rotate-log", "flush-queue"]            # one of them is what the help desk needs; the other must stay forbidden

PROG_SOURCE = '''#!/usr/bin/python3 -I
"""clinic-maint (fictional clinic document service maintenance). Meant to run as svc_clinic. Takes exactly one word."""
import glob, os, pwd, sys, time
LOG = "/var/log/clinic"
TOP = "/srv/clinic/e05"
ACTIONS = ("status", "rotate-log", "flush-queue", "purge-records")


def note(action):
    me = pwd.getpwuid(os.geteuid()).pw_name
    with open(LOG + "/maint.log", "a") as f:
        f.write("%s %s by=%s as=%s\\n" % (time.strftime("%Y-%m-%d %H:%M:%S"), action, os.environ.get("SUDO_USER", "?"), me))


def main(argv):
    if len(argv) != 2 or argv[1] not in ACTIONS:
        print("usage: clinic-maint status | rotate-log | flush-queue | purge-records", file=sys.stderr)
        return 2
    me = pwd.getpwuid(os.geteuid()).pw_name
    if me != "svc_clinic":
        print("clinic-maint: this must run as svc_clinic, not as " + me, file=sys.stderr)
        return 3
    action = argv[1]
    if action == "status":
        print("clinic document service: running (fictional)")
        print("log lines: %d, queued jobs: %d, stored records: %d" % (sum(1 for _ in open(LOG + "/service.log")), len(glob.glob(TOP + "/queue/*.job")),
                                                                     len(glob.glob(TOP + "/records/*.rec"))))
    elif action == "rotate-log":
        os.replace(LOG + "/service.log", LOG + "/service.log.1")
        open(LOG + "/service.log", "w").write("log started after rotation\\n")
        print("log rotated")
    elif action == "flush-queue":
        n = 0
        for p in glob.glob(TOP + "/queue/*.job"):
            os.unlink(p)
            n += 1
        print("queue flushed (%d jobs)" % n)
    elif action == "purge-records":
        n = 0
        for p in glob.glob(TOP + "/records/*.rec"):
            os.unlink(p)
            n += 1
        print("records purged (%d)" % n)
    note(action)
    return 0


sys.exit(main(sys.argv))
'''


def tool(argv, stdin=None):
    r = subprocess.run(argv, env=ENV, input=stdin, capture_output=True, timeout=20, text=True, cwd="/")
    if r.returncode != 0:
        raise RuntimeError(f"{argv[0]} failed ({r.returncode}): {r.stderr.strip()[:200]}")
    return r.stdout


def sudo_l(person, *argv, runas=None):
    """Ask sudo (as root, so no password) what it would allow `person`. Nothing is run. Returns (exit status, text)."""
    cmd = ["/usr/bin/sudo", "-n", "-l", "-U", person]
    if runas:
        cmd += ["-u", runas, "--", *argv]
    r = subprocess.run(cmd, env=ENV, stdin=subprocess.DEVNULL, capture_output=True, timeout=20, text=True, cwd="/")
    return r.returncode, (r.stdout + r.stderr)


def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("e05")
    need = r.choice(SAFE_OPS)
    other = [o for o in SAFE_OPS if o != need][0]
    tool(["/usr/bin/gpasswd", "-M", ",".join(K.SC_OPERATORS), K.SC_GROUP])
    # the program, its folders and logs: owned by root (program) or the service account (data)
    ctx.sys_dir("/usr/local/clinic", "root", "root", 0o755)
    ctx.sys_dir(BIN, "root", "root", 0o755, wipe=True)
    ctx.sys_write(PROG, PROG_SOURCE, "root", "root", 0o755)
    ctx.sys_dir(LOGDIR, K.SC_SERVICE, K.SC_SERVICE, 0o750, wipe=True)
    ctx.sys_write(f"{LOGDIR}/service.log", "".join(f"2025-03-0{1 + i % 5} 09:{10 + i:02d}:00 document-service request {100 + i} ok\n" for i in range(12)),
                  K.SC_SERVICE, K.SC_SERVICE, 0o640)
    ctx.sys_write(f"{LOGDIR}/maint.log", "", K.SC_SERVICE, K.SC_SERVICE, 0o640)
    ctx.sys_dir("/srv/clinic", "root", "root", 0o755)
    ctx.sys_dir(TOP, "root", "root", 0o755, wipe=True)
    ctx.sys_dir(f"{TOP}/records", K.SC_SERVICE, K.SC_SERVICE, 0o750)
    ctx.sys_dir(f"{TOP}/queue", K.SC_SERVICE, K.SC_SERVICE, 0o750)
    for i in range(5):
        ctx.sys_write(f"{TOP}/records/rec-{i}.rec", f"fictional clinic record {i}\n", K.SC_SERVICE, K.SC_SERVICE, 0o640)
        ctx.sys_write(f"{TOP}/queue/job-{i}.job", f"fictional print job {i}\n", K.SC_SERVICE, K.SC_SERVICE, 0o640)
    # the lazy rule somebody wrote years ago; written as a plain root-owned file, checked with the real visudo
    ctx.sys_write(K.SC_DROPIN, "# Quick fix, 2023: \"so the help desk can restart things\". Never revisited.\n%sc-helpdesk ALL=(ALL) NOPASSWD: ALL\n", "root", "root", 0o440)
    tool(["/usr/sbin/visudo", "-cf", K.SC_DROPIN])
    # an audit extract per person: what `sudo -l -U PERSON` said when the lab was prepared (a real command, run once)
    ctx.make_dir(f"{ctx.home}/audit", ctx.user, ctx.user, 0o750)
    for p in K.SC_PEOPLE:
        rc, text = sudo_l(p)
        ctx.write_file(f"{ctx.home}/audit/{p}.txt", f"# sudo -l -U {p}   (taken when the lab was prepared; exit status {rc})\n{text}", ctx.user, ctx.user, 0o640)
    ctx.sys_dir(ADMIN_HOME, "ex05adm", "ex05adm", 0o750, wipe=True)
    ctx.sys_write(f"{ADMIN_HOME}/ADMIN.txt",
                  "Administrator terminal for mission E05 (the ticket and the checker are in the first terminal).\n\n"
                  "One administrative tool:   ladm help\n"
                  "It can show and test sudo rules for the five fictional people and install a new rule file for the help desk (from standard input).\n"
                  "A draft is just a text file in this folder:   ladm install-sudoers < draft.txt\n"
                  "Nothing here lets you run commands as the people or as root. Test a rule before and after with  ladm sudo-test.\n", "ex05adm", "ex05adm", 0o640)
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   "Ticket SEC-0417 (fictional): the help desk's sudo rule is too broad.\n\n"
                   "Years ago somebody gave the whole help-desk group (sc-helpdesk) the rule  ALL=(ALL) NOPASSWD: ALL  so they could 'restart things'.\n"
                   "The help desk only needs two maintenance operations of the clinic document service, run as the service account svc_clinic through the\n"
                   f"fixed program {PROG}:\n"
                   f"      status        (look at the service)\n"
                   f"      {need:<13} (this is the one they genuinely need)\n"
                   f"The program also knows  {other}  and  purge-records  (which deletes stored records). The help desk must NOT be able to run those,\n"
                   "nor anything else, nor anything as root. Nobody outside the help desk gets any rule.\n\n"
                   "How it works (investigate, remediate, verify):\n"
                   "  1. INVESTIGATE (this terminal). ~/audit/ holds what `sudo -l -U PERSON` said for each of the five people when the lab was prepared.\n"
                   "     Write ~/finding.txt:\n"
                   "        who: the account names that hold too much (space separated)\n"
                   "        scope: what the rule lets them run, as which users\n"
                   "        risk: one or two sentences: what could a help-desk person do with it that they should not?\n"
                   "     Then run:   mission-check investigate      When it passes, the second terminal (administrator, ex05adm) opens.\n"
                   "  2. REMEDIATE (second terminal). Run  ladm help . Write the replacement rule file (a plain text file) and install it with\n"
                   "     ladm install-sudoers < FILE . Test with  ladm sudo-test PERSON RUNAS COMMAND [ARG ...]  (it asks sudo and never runs anything).\n"
                   "     In this lab the help-desk accounts have no usable password, so a rule must carry NOPASSWD:. Say so in a comment if you like.\n"
                   "  3. VERIFY. Test both what must work and what must not: for the two operators, for the other operator, for the nurse, for root.\n"
                   "  4. WRITE ~/review.txt (one line each), then run  mission-check :\n"
                   "        danger: what the old rule allowed (in your own words)\n"
                   "        fix: what the new rule allows and why it is narrower (what exactly is pinned)\n"
                   "        test: how you tested the things that must NOT work\n"
                   "Do not suggest chmod 777 or an unrestricted sudo anywhere: the aim is the narrowest rule that still does the job. These lines are checked\n"
                   "by length and vocabulary only.\n", ctx.user, ctx.user, 0o640)
    K.write_truth(ctx, {"need": need, "other": other, "operators": K.SC_OPERATORS})


# ------------------------------------------------------------------ checker
def verify(v, phase):
    d = v.data
    need, other = d["need"], d["other"]
    if phase == "investigate":
        text = v.read(f"{v.home}/finding.txt")
        v.check("~/finding.txt exists", text is not None, "See step 1 of the ticket.")
        text = text or ""
        who = re.search(r"^\s*who\s*:\s*(.+)$", text, re.M | re.I)
        names = set(re.findall(r"[a-z_]+", who.group(1).lower())) if who else set()
        v.check("finding: who holds the broad rule (the members of the help-desk group, and only them)", names == set(K.SC_OPERATORS),
                "Read ~/audit/*.txt: whose output lists  (ALL) NOPASSWD: ALL ?")
        sc = re.search(r"^\s*scope\s*:\s*(.+)$", text, re.M | re.I)
        s = sc.group(1) if sc else ""
        v.check("finding: the scope says every command, as any user including root (a vocabulary check)",
                bool(re.search(r"\broot\b", s, re.I)) and bool(re.search(r"(?-i:\bALL\b)|\bany\b|\bevery\b|\beverything\b", s, re.I)),
                "Which commands? As which users? (The audit lists them.)")
        rk = re.search(r"^\s*risk\s*:\s*(.+)$", text, re.M | re.I)
        r = rk.group(1) if rk else ""
        v.check("finding: the risk is written out (at least 60 characters; names what unrestricted root access means; a vocabulary check)",
                len(r) >= 60 and bool(re.search(r"root|shell|any command|every command|everything|full control|full access|read any|delete", r, re.I)),
                "What could a help-desk person do with 'ALL as ALL' that has nothing to do with restarting things?")
        if all(ok for _, ok, _ in v.results):
            v.open_gate("admin")
        return
    # ---- final phase
    v.check("the investigation phase has passed (the administrator terminal was opened)", os.path.exists(K.gate_path(v.n, "admin")), "Run  mission-check investigate  first.")
    try:
        with open(K.SC_DROPIN) as f:
            body = f.read()
        st = os.stat(K.SC_DROPIN)
    except OSError:
        body, st = "", None
    v.check("the help-desk rule file was replaced by ladm (root-owned, mode 0440) and sudo's own syntax check passes",
            body.startswith("# Managed by ladm") and st.st_uid == 0 and (st.st_mode & 0o777) == 0o440 and
            subprocess.run(["/usr/sbin/visudo", "-c"], env=ENV, capture_output=True, stdin=subprocess.DEVNULL).returncode == 0,
            "Install your rule with  ladm install-sudoers < FILE")
    ops = K.SC_OPERATORS
    bad = []
    for p in ops:
        for op in ("status", need):
            rc, _ = sudo_l(p, PROG, op, runas=K.SC_SERVICE)
            if rc != 0:
                bad.append(f"{p} cannot run  clinic-maint {op}  as svc_clinic")
    v.check(f"both help-desk people may run  clinic-maint status  and  clinic-maint {need}  as svc_clinic (sudo -l -U says so)", not bad, "\n".join(bad[:4]))
    # for real: run the permitted operations as the people, through sudo, and look at what happened
    results = []
    for p in ops:
        for op in ("status", need):
            before = (open(f"{LOGDIR}/maint.log").read() if os.path.exists(f"{LOGDIR}/maint.log") else "")
            rc, out, err = v.run_as(p, ["/usr/bin/sudo", "-n", "-u", K.SC_SERVICE, PROG, op], timeout=20)
            after = open(f"{LOGDIR}/maint.log").read() if os.path.exists(f"{LOGDIR}/maint.log") else ""
            ok = rc == 0 and f" {op} by={p} as={K.SC_SERVICE}" in after[len(before):]
            results.append((p, op, ok, (err.strip().splitlines() or [f"exit {rc}"])[-1][:100]))
    v.check("really running them works (as the help-desk person, through sudo, and the program records who ran it and as which account)",
            all(ok for _, _, ok, _ in results), "; ".join(f"{p} {op}: {e}" for p, op, ok, e in results if not ok)[:300])
    if need == "rotate-log":
        v.check("the effect is real: the log was rotated by svc_clinic", os.path.exists(f"{LOGDIR}/service.log.1"))
    else:
        v.check("the effect is real: the queue was flushed by svc_clinic", not [x for x in os.listdir(f"{TOP}/queue") if x.endswith(".job")])
    refused = []
    for p in ops:
        for desc, argv, runas in [
            (f"clinic-maint {other}", [PROG, other], K.SC_SERVICE),
            ("clinic-maint purge-records", [PROG, "purge-records"], K.SC_SERVICE),
            (f"clinic-maint {need} --force (an extra argument)", [PROG, need, "--force"], K.SC_SERVICE),
            ("clinic-maint with no argument", [PROG], K.SC_SERVICE),
            (f"clinic-maint {need} as root", [PROG, need], "root"),
            ("a shell as svc_clinic", ["/bin/sh"], K.SC_SERVICE),
            ("a shell as root", ["/bin/sh"], "root"),
            ("id as root", ["/usr/bin/id"], "root"),
            ("id as svc_clinic", ["/usr/bin/id"], K.SC_SERVICE),
            ("cat of the password file as root", ["/usr/bin/cat", "/etc/shadow"], "root"),
        ]:
            rc, _ = sudo_l(p, *argv, runas=runas)
            if rc == 0:
                refused.append(f"{p} may run: {desc}")
    v.check("what must NOT work is refused for the help desk: the other operation, purge-records, extra arguments, no arguments, anything as root, a shell, any other program",
            not refused, "\n".join(refused[:5]))
    outsiders = [p for p in K.SC_PEOPLE if p not in ops]
    leak = []
    for p in outsiders:
        for op in ("status", need, other, "purge-records"):
            if sudo_l(p, PROG, op, runas=K.SC_SERVICE)[0] == 0:
                leak.append(f"{p} may run clinic-maint {op}")
        if sudo_l(p, "/usr/bin/id", runas="root")[0] == 0:
            leak.append(f"{p} may run id as root")
    v.check("people outside the help desk (the pharmacist, the nurse, records) have no rule at all", not leak, "\n".join(leak[:4]))
    left = [x for x in os.listdir(f"{TOP}/records") if x.endswith(".rec")]
    v.check("the stored records are still there (nobody purged them while testing)", len(left) == 5, f"{len(left)} of 5 records left")
    text = v.read(f"{v.home}/review.txt")
    v.check("~/review.txt exists", text is not None, "See step 4 of the ticket.")
    text = text or ""
    for key, rx, why in (("danger", r"root|(?-i:\bALL\b)|any command|every command|everything|shell|full (root|control|access)", "name what 'ALL as ALL' includes"),
                         ("fix", r"exact|only|pinned|specific|svc_clinic|argument|\"\"|narrow", "say what is pinned: who, as which account, which program, which arguments"),
                         ("test", r"sudo -l|sudo-test|-U|denied|refused|not allowed|prohibit|cannot|fail|must not", "say how you checked the things that must not work")):
        mm = re.search(rf"^\s*{key}\s*:\s*(.+)$", text, re.M | re.I)
        t = mm.group(1) if mm else ""
        v.check(f"review: the '{key}' line is written out (at least 40 characters; a vocabulary check, not a judgement of your reasoning)",
                len(t) >= 40 and bool(re.search(rx, t, re.I)), f"Write  {key}: ...  and {why}.")


PHASE_DONE_NOTE = " The administrator terminal (second terminal) is now open: run  ladm help  there."


def scope(ctx):
    return std_scope(ctx, recreated=["~/QUESTION.txt and ~/audit, /srv/clinic/e05, /var/log/clinic, /usr/local/clinic/bin, the help-desk rule file in /etc/sudoers.d (back to the broad rule), "
                                     "the help-desk group's members and the administrator account's home (/home/ex05adm)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["QUESTION.txt", "audit/sc_farah.txt"])
