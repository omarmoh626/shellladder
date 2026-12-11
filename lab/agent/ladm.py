#!/usr/bin/python3 -I
"""ladm -- the delegated administration tool of the practical missions E03 (joiner/mover/leaver) and E05 (scoped sudo), and of the capstone
(its requests live in ladm_cap.py).

It is the ONLY administrative access those missions give, and it is given to a separate administrator account (ex03adm, ex05adm), never
to the mission account, and only after the mission's investigation phase has passed (a root-only gate file). Every request is checked
against fixed lists: an exact account name, an exact group name, a fixed option. Nothing a caller types is handed to a shell, no name is
looked up by pattern, no option that selects a numeric ID, a home directory, a shell or "allow duplicates" exists, and the real tools are
run with absolute paths and a clean environment. Accounts and groups outside the mission's own fictional set (every rungNN, exNN, the
services account, root, the sudo group, GID 11900 ...) cannot be named at all.

It is started through sudo (`/usr/local/bin/ladm` runs `sudo -n /opt/ladder/ladm.py ARGS`), so all validation lives here."""
import os
import pwd
import re
import signal
import subprocess
import sys
import time

sys.path.insert(0, "/opt/ladder")
import missionkit as K  # noqa: E402
import ladm_cap  # noqa: E402

ENV = {"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "LANG": "C", "LC_ALL": "C"}
MAX_STDIN = 8192

POLICY = {
    "ex03adm": {"n": 303, "people": K.JML_PEOPLE, "groups": K.JML_GROUPS, "uids": range(11620, 11628)},
    "ex05adm": {"n": 305, "people": K.SC_PEOPLE},
    "cap34adm": {"n": K.CAPSTONE, "people": K.CAP_PEOPLE, "groups": K.CAP_GROUPS, "uids": range(0)},
}

HELP = {
    "ex03adm": """ladm: delegated administration of the E03 people and groups (nothing else can be named)
  ladm list                          who is in which jml-* group, whether the account is locked, when it expires, running processes
  ladm gpasswd -a PERSON GROUP       add PERSON to GROUP
  ladm gpasswd -d PERSON GROUP       remove PERSON from GROUP
  ladm usermod -L PERSON             lock the password          (-U unlocks it)
  ladm chage -E DATE PERSON          set the account expiry: 0 = expired already, -1 = never, or YYYY-MM-DD
  ladm chage -l PERSON               show the ageing information
  ladm passwd -S PERSON              show the password status
  ladm end-sessions PERSON           end every running process of PERSON
PERSON and GROUP must be spelled exactly as in the ticket.""",
    "ex05adm": """ladm: delegated administration of the E05 sudo rules (nothing else can be changed)
  ladm list                          who is in the help-desk group, and whether the rule file is the managed one
  ladm sudoers-show                  print the current rule file for the help desk
  ladm sudo-list PERSON              what sudo says PERSON may run (sudo -l -U PERSON); nothing is run
  ladm sudo-test PERSON RUNAS CMD [ARG ...]   would sudo allow PERSON to run CMD ARG ... as RUNAS (root or svc_clinic)? nothing is run
  ladm install-sudoers < FILE        check and install the rule file from standard input (it replaces the current one as a whole)
Rule lines look like:   %sc-helpdesk ALL=(svc_clinic) NOPASSWD: /usr/local/clinic/bin/clinic-maint rotate-log, /usr/local/clinic/bin/clinic-maint status
Only people and the group sc-helpdesk, only the run-as account svc_clinic, only programs in /usr/local/clinic/bin, and every
program needs its arguments written out (or "" for none). The tool writes the file itself from what it understood.""",
}


def die(msg, code=2):
    print(f"ladm: {msg}", file=sys.stderr)
    sys.exit(code)


def run(argv, tries=1, timeout=20):
    """Run one real tool: fixed argv, absolute path, no shell, clean environment, no stdin. Relays its output. Returns its exit status."""
    for attempt in range(tries):
        try:
            r = subprocess.run(argv, env=ENV, stdin=subprocess.DEVNULL, capture_output=True, timeout=timeout, cwd="/")
        except subprocess.TimeoutExpired:
            die("the tool did not finish in time", 1)
        err = r.stderr.decode("utf-8", "replace")
        if r.returncode != 0 and "lock" in err and attempt + 1 < tries:     # another change holds /etc/group for a moment
            time.sleep(0.3)
            continue
        sys.stdout.write(r.stdout.decode("utf-8", "replace"))
        sys.stderr.write(err)
        return r.returncode
    return 1


def shadow_row(user):
    with open("/etc/shadow") as f:
        for line in f:
            p = line.rstrip("\n").split(":")
            if p[0] == user:
                return p
    return None


def need_person(tok, pol):
    if tok not in pol["people"]:
        die(f"{tok[:40]!r} is not one of the people you administer here ({', '.join(pol['people'])}).")
    return tok


def need_group(tok, pol):
    if tok not in pol["groups"]:
        die(f"{tok[:40]!r} is not one of the groups you administer here ({', '.join(pol['groups'])}).")
    return tok


def members(group):
    with open("/etc/group") as f:
        for line in f:
            p = line.rstrip("\n").split(":")
            if p[0] == group:
                return [m for m in p[3].split(",") if m]
    return []


# ------------------------------------------------------------------ E03
def e03_list(pol):
    today = int(time.time() // 86400)
    for who in pol["people"]:
        gs = [g for g in pol["groups"] if who in members(g)]
        row = shadow_row(who)
        state = "locked" if row and row[1].startswith("!") else "password usable"
        exp = row[7] if row and len(row) > 7 else ""
        if exp == "":
            ex = "never expires"
        else:
            ex = ("EXPIRED (day %s)" if int(exp) <= today else "expires on day %s") % exp
        n = len(K.procs_of(pwd.getpwnam(who).pw_uid))
        print(f"{who:<11} groups: {', '.join(gs) or 'none':<40} {state}; {ex}; {n} running process(es)")
    return 0


def e03(args, pol):
    if not args:
        die("missing request. Try: ladm help")
    op, rest = args[0], args[1:]
    if op == "list" and not rest:
        return e03_list(pol)
    if op == "gpasswd" and len(rest) == 3 and rest[0] in ("-a", "-d"):
        return run(["/usr/bin/gpasswd", rest[0], need_person(rest[1], pol), need_group(rest[2], pol)], tries=6)
    if op == "usermod" and len(rest) == 2 and rest[0] in ("-L", "-U"):
        return run(["/usr/sbin/usermod", rest[0], need_person(rest[1], pol)], tries=6)
    if op == "chage" and len(rest) == 3 and rest[0] == "-E":
        when = rest[1]
        if when not in ("0", "-1"):
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", when):
                die("the expiry must be 0, -1 or a date like 2030-01-31.")
            try:
                time.strptime(when, "%Y-%m-%d")
            except ValueError:
                die("that is not a real date.")
        return run(["/usr/bin/chage", "-E", when, need_person(rest[2], pol)], tries=6)
    if op == "chage" and len(rest) == 2 and rest[0] == "-l":
        return run(["/usr/bin/chage", "-l", need_person(rest[1], pol)])
    if op == "passwd" and len(rest) == 2 and rest[0] == "-S":
        return run(["/usr/bin/passwd", "-S", need_person(rest[1], pol)])
    if op == "end-sessions" and len(rest) == 1:
        who = need_person(rest[0], pol)
        uid = pwd.getpwnam(who).pw_uid
        if uid not in pol["uids"]:
            die("refused.")
        n = 0
        for pid, _start, _g in K.procs_of(uid):
            try:
                os.kill(pid, signal.SIGKILL)
                n += 1
            except ProcessLookupError:
                pass
        time.sleep(0.2)
        print(f"ended {n} process(es) of {who}")
        return 0
    die("that request is not available. Try: ladm help")


# ------------------------------------------------------------------ E05
CMD_RE = re.compile(r"^/(?:usr/(?:local/clinic/)?bin|bin)/[a-z][a-z0-9._-]*\Z")
ARG_RE = re.compile(r"^-{0,2}[a-z][a-z0-9._-]*\Z")
RULE_RE = re.compile(r'^(?P<who>%sc-helpdesk|sc_amira|sc_dalia|sc_farah|sc_goran|sc_hana)[ \t]+ALL[ \t]*=[ \t]*\([ \t]*svc_clinic[ \t]*\)'
                     r'[ \t]*NOPASSWD:[ \t]*(?P<cmds>.+)\Z')
CLAUSE_RE = re.compile(r'^(?P<path>/usr/local/clinic/bin/[a-z][a-z0-9-]*)[ \t]+(?P<args>""|[a-z][a-z0-9-]*(?:[ \t]+[a-z][a-z0-9-]*){0,2})\Z')


def parse_sudoers(text):
    """Returns (rendered_text, None) or (None, [reasons]). Anything outside the tiny grammar is refused, never passed on."""
    problems, rules = [], []
    lines = text.split("\n")
    if len(lines) > 60:
        return None, ["the file is far longer than a help-desk rule needs (more than 60 lines)."]
    for no, raw in enumerate(lines, 1):
        line = raw.strip()
        if not line:
            continue
        if any(ord(c) < 32 or ord(c) > 126 for c in raw if c not in "\t\r"):
            problems.append(f"line {no}: only plain printable characters are accepted.")
            continue
        low = line.lower()
        if line.startswith("#"):
            if re.match(r"#\s*(include|includedir)\b", low) or line.startswith("#include"):
                problems.append(f"line {no}: include directives are not accepted.")
            continue                                            # an ordinary comment is dropped, not copied
        if line.startswith("@") or low.startswith("defaults") or "\\" in line:
            problems.append(f"line {no}: Defaults, @include directives and line continuations are not accepted here.")
            continue
        m = RULE_RE.match(line)
        if not m:
            why = "a rule must look like  WHO ALL=(svc_clinic) NOPASSWD: /usr/local/clinic/bin/PROGRAM ARGUMENTS"
            if re.search(r"\bALL\b\s*$", line) or ": ALL" in line or "=(ALL" in line.replace(" ", ""):
                why = "that grants ALL (every command, or every user to run as). The help desk may run named programs as svc_clinic only"
            elif "!" in line:
                why = "negation (!) is not accepted: list what is allowed instead"
            elif "*" in line or "?" in line or "[" in line:
                why = "wildcards are not accepted: they make a rule broader than it reads"
            problems.append(f"line {no}: {why}.")
            continue
        clauses = []
        for part in m.group("cmds").split(","):
            c = CLAUSE_RE.match(part.strip())
            if not c:
                problems.append(f"line {no}: {part.strip()[:60]!r} is not an allowed command. Use  /usr/local/clinic/bin/PROGRAM word word  "
                                f"or  /usr/local/clinic/bin/PROGRAM \"\"  for no arguments. A program written without arguments lets the "
                                f"person pass ANY arguments, so the arguments must be written out.")
                continue
            path = c.group("path")
            try:
                st = os.stat(path)
            except OSError:
                problems.append(f"line {no}: {path} does not exist.")
                continue
            if not os.path.isfile(path) or st.st_uid != 0 or st.st_mode & 0o022 or not st.st_mode & 0o100:
                problems.append(f"line {no}: {path} is not a root-owned program that only root can change.")
                continue
            clauses.append(f"{path} {c.group('args')}")
        if clauses:
            rules.append(f"{m.group('who')} ALL=(svc_clinic) NOPASSWD: {', '.join(clauses)}")
    if problems:
        return None, problems
    if not rules:
        return None, ["no rule found. (An empty file would remove the help desk's access altogether; that is not the aim.)"]
    return "# Managed by ladm (E05). Replaced as a whole each time.\n" + "\n".join(rules) + "\n", None


def e05(args, pol):
    if not args:
        die("missing request. Try: ladm help")
    op, rest = args[0], args[1:]
    if op == "list" and not rest:
        print(f"group {K.SC_GROUP}: {', '.join(members(K.SC_GROUP)) or 'nobody'}")
        try:
            managed = open(K.SC_DROPIN).read().startswith("# Managed by ladm")
        except OSError:
            managed = False
        print(f"rule file {K.SC_DROPIN}: {'written by ladm' if managed else 'the original (not yet replaced)'}")
        return 0
    if op == "sudoers-show" and not rest:
        try:
            sys.stdout.write(open(K.SC_DROPIN).read())
        except OSError:
            die("there is no rule file.", 1)
        return 0
    if op == "sudo-list" and len(rest) == 1:
        return run(["/usr/bin/sudo", "-n", "-l", "-U", need_person(rest[0], pol)])
    if op == "sudo-test" and 3 <= len(rest) <= 7:
        who = need_person(rest[0], pol)
        if rest[1] not in ("root", K.SC_SERVICE):
            die("RUNAS must be root or svc_clinic.")
        if not CMD_RE.match(rest[2]) or not all(ARG_RE.match(a) for a in rest[3:]):
            die("CMD must be an absolute path like /usr/local/clinic/bin/clinic-maint, and arguments plain words (this only asks sudo; nothing is run).")
        return run(["/usr/bin/sudo", "-n", "-l", "-U", who, "-u", rest[1], "--", rest[2], *rest[3:]])
    if op == "install-sudoers" and not rest:
        if os.isatty(0):
            die("give the rule file on standard input:  ladm install-sudoers < myrules.txt")
        data = sys.stdin.buffer.read(MAX_STDIN + 1)
        if len(data) > MAX_STDIN:
            die("the file is too long.")
        try:
            text = data.decode("ascii")
        except UnicodeDecodeError:
            die("only plain ASCII text is accepted.")
        out, problems = parse_sudoers(text)
        if problems:
            print("ladm: the rule file was NOT installed:", file=sys.stderr)
            for p in problems[:12]:
                print(f"  {p}", file=sys.stderr)
            return 1
        tmp = K.SC_DROPIN + ".tmp"                              # a name with a dot: sudo ignores it while it is being checked
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW, 0o440)
        try:
            os.fchown(fd, 0, 0)
            os.fchmod(fd, 0o440)
            os.write(fd, out.encode())
            os.fsync(fd)
        finally:
            os.close(fd)
        r = subprocess.run(["/usr/sbin/visudo", "-cf", tmp], env=ENV, stdin=subprocess.DEVNULL, capture_output=True, timeout=20)
        if r.returncode != 0:
            os.unlink(tmp)
            print("ladm: sudo's own syntax check refused the file; nothing was changed.", file=sys.stderr)
            return 1
        os.replace(tmp, K.SC_DROPIN)
        print(f"installed {K.SC_DROPIN}:")
        sys.stdout.write(out)
        return 0
    die("that request is not available. Try: ladm help")


def main(argv):
    caller = os.environ.get("SUDO_USER", "")
    pol = POLICY.get(caller)
    if os.geteuid() != 0 or pol is None:
        die("this tool is not available to your account.")
    try:
        if str(pwd.getpwnam(caller).pw_uid) != os.environ.get("SUDO_UID", ""):
            die("this tool is not available to your account.")
    except KeyError:
        die("this tool is not available to your account.")
    if argv and argv[0] == "help":
        print(ladm_cap.HELP if caller == "cap34adm" else HELP[caller])
        return 0
    if not os.path.exists(K.gate_path(pol["n"], "admin")):
        die("administrator access has not been provided yet. Finish the investigation phase first: run  mission-check investigate  "
            "in the first terminal.")
    if caller == "cap34adm":
        return ladm_cap.cap(sys.modules[__name__], argv, pol)
    return (e03 if caller == "ex03adm" else e05)(argv, pol)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
