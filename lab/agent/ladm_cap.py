"""ladm requests of the capstone (C34). Imported by ladm.py, which has already checked WHO is calling (the capstone's administrator
account, only after the investigation phase passed). Everything here is validated against fixed lists: an exact account name, an exact
group name, one of three folder names, four cron file names, a credential id that exists in the service's table. Nothing is handed to a
shell, no path comes from the caller, and every change has an undo, so a slip does not force the learner to start the mission again."""
import grp
import json
import os
import pwd
import re
import stat
import sys
import time

import ladderlib as L
import missionkit as K

TOKENS = f"{K.CAP_DATA}/tokens.json"
REVOKED = f"{K.CAP_DATA}/revoked.json"
KEY_RE = re.compile(r"^[a-z]{2,3}-[0-9a-f]{8}\Z")
MODE_RE = re.compile(r"^[02][0-7]{3}\Z")
MAX_STDIN = 1024

HELP = f"""ladm: delegated administration for the capstone incident (nothing else can be named; every change can be undone)
  ladm list                          the seven accounts (groups, locked, expiry), the three folders (mode, group), the cron files, the outbox, the credentials
  ladm gpasswd -a PERSON GROUP       add PERSON to GROUP        (-d removes). GROUP is cap-referrals, cap-results or cap-billing
  ladm usermod -L PERSON             lock the password          (-U unlocks it)
  ladm chage -E DATE PERSON          set the account expiry: 0 = expired already, -1 = never, or YYYY-MM-DD     (chage -l PERSON shows it)
  ladm passwd -S PERSON              show the password status
  ladm docs-mode FOLDER MODE         set the mode of {K.CAP_DOCS}/FOLDER (referrals, results or billing), for example 2770
                                     (four octal digits, the first one 0 or 2: 2 is the setgid bit)
  ladm cron-install < LINE           install THE export job as /etc/cron.d/clinic-export from one line on standard input:
                                       MINUTE HOUR DAY MONTH WEEKDAY {K.CAP_JOB_USER} {K.CAP_EXPORT_SCRIPT}
  ladm cron-remove NAME              remove NAME from /etc/cron.d: one of {', '.join(K.CAP_CRON_NAMES)}
  ladm cron-restore NAME             put one of the original files back exactly as it was: clinic-export.cron, docs-sync or clinic-logs
  ladm purge-outbox                  delete every file in the outbox folder ({K.CAP_OUTBOX})
  ladm token-list                    the document service's credentials: key id, label, scopes, state (the secrets themselves are never shown)
  ladm token-revoke KEYID            the service refuses that credential from its next request on
  ladm token-restore KEYID           undo a revocation (it exists so that a slip does not cost you the investigation; real services often cannot do this)
PERSON, GROUP, FOLDER, NAME and KEYID must be spelled exactly."""


def need_cron_name(H, tok, allowed=None):
    names = allowed or K.CAP_CRON_NAMES
    if tok not in names:
        H.die(f"{tok[:40]!r} is not one of the cron files of this incident ({', '.join(names)}).")
    return tok


def load_tokens():
    with open(TOKENS) as f:
        table = json.load(f)
    try:
        with open(REVOKED) as f:
            gone = set(json.load(f))
    except (OSError, ValueError):
        gone = set()
    return table, gone


def save_revoked(gone):
    """Atomically replace the revocation list; the service reads it again on every request."""
    tmp = REVOKED + ".tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW, 0o600)
    try:
        uid = pwd.getpwnam("ladsvc").pw_uid
        os.fchown(fd, uid, uid)
        os.fchmod(fd, 0o600)
        os.write(fd, (json.dumps(sorted(gone)) + "\n").encode())
        os.fsync(fd)
    finally:
        os.close(fd)
    os.replace(tmp, REVOKED)


def cron_rule(name):
    """Would cron load /etc/cron.d/NAME? (man 8 cron: letters, digits, underscore, hyphen only; a regular file owned by root and not
    writable by group or others.)"""
    if not re.fullmatch(r"[A-Za-z0-9_-]+", name):
        return False, "ignored by cron: the name must be only letters, digits, _ and - (a dot is not allowed)"
    st = os.lstat(f"{K.CAP_CRON_DIR}/{name}")
    if not stat.S_ISREG(st.st_mode) or st.st_uid != 0 or st.st_mode & 0o022:
        return False, "ignored by cron: it must be a regular file owned by root and not writable by group or others"
    return True, "loaded by cron"


def write_cron(name, text):
    tmp = f"{K.CAP_CRON_DIR}/.{name}.tmp"                  # a leading dot: cron ignores the file while it is being written
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW, 0o644)
    try:
        os.fchown(fd, 0, 0)
        os.fchmod(fd, 0o644)
        os.write(fd, text.encode())
        os.fsync(fd)
    finally:
        os.close(fd)
    os.replace(tmp, f"{K.CAP_CRON_DIR}/{name}")


def valid_field(tok, lo, hi):
    for part in tok.split(","):
        m = re.fullmatch(r"(\*|(\d{1,2})(?:-(\d{1,2}))?)(?:/(\d{1,2}))?", part)
        if not m:
            return False
        if m.group(1) != "*":
            a = int(m.group(2))
            b = int(m.group(3)) if m.group(3) else a
            if not (lo <= a <= hi and lo <= b <= hi and a <= b):
                return False
            if m.group(4) is not None and not m.group(3):
                return False                                # "5/10" is not a form this tool accepts
        if m.group(4) is not None and not 1 <= int(m.group(4)) <= 59:
            return False
    return True


def parse_job_line(text):
    """-> (schedule, None) or (None, reason). Exactly one job line; the user and the command are fixed, only the schedule is free."""
    lines = [ln.strip() for ln in text.split("\n") if ln.strip() and not ln.strip().startswith("#")]
    if len(lines) != 1:
        return None, "give exactly one line: MINUTE HOUR DAY MONTH WEEKDAY USER COMMAND"
    if any(ord(c) < 32 or ord(c) > 126 for c in lines[0] if c != "\t"):
        return None, "only plain printable characters are accepted."
    parts = lines[0].split()
    if len(parts) < 7:
        return None, "a file in /etc/cron.d needs five time fields, then the USER to run as, then the command (unlike a personal crontab, which has no user field)."
    sched, user, cmd = parts[:5], parts[5], " ".join(parts[6:])
    for tok, (lo, hi), label in zip(sched, ((0, 59), (0, 23), (1, 31), (1, 12), (0, 7)), ("minute", "hour", "day of month", "month", "weekday")):
        if not valid_field(tok, lo, hi):
            return None, f"the {label} field {tok[:20]!r} is not accepted (use numbers, *, ranges A-B, lists, or */N)."
    if user == "root":
        return None, f"the export job must not run as root: it only reads one token file and writes one folder, so it runs as {K.CAP_JOB_USER} (least privilege)."
    if user != K.CAP_JOB_USER:
        return None, f"the export job runs as {K.CAP_JOB_USER}, not as {user[:30]!r}."
    if cmd != K.CAP_EXPORT_SCRIPT:
        return None, f"the command must be exactly {K.CAP_EXPORT_SCRIPT} (this tool installs the export job, nothing else)."
    return " ".join(sched), None


def cap(H, args, pol):
    if not args:
        H.die("missing request. Try: ladm help")
    op, rest = args[0], args[1:]
    if op in ("gpasswd", "usermod", "chage") or (op == "passwd" and rest[:1] == ["-S"]):
        return H.e03(args, pol)                              # the same strictly validated shadow-tool requests as in E03
    if op == "list" and not rest:
        today = int(time.time() // 86400)
        for who in pol["people"]:
            gs = [g for g in pol["groups"] if who in H.members(g)]
            row = H.shadow_row(who)
            state = "locked" if row and row[1].startswith("!") else "password usable"
            exp = row[7] if row and len(row) > 7 else ""
            ex = "never expires" if exp == "" else (("EXPIRED (day %s)" if int(exp) <= today else "expires on day %s") % exp)
            print(f"{who:<10} groups: {', '.join(gs) or 'none':<34} {state}; {ex}")
        for f in K.CAP_FOLDERS:
            st = os.stat(f"{K.CAP_DOCS}/{f}")
            print(f"folder {f:<10} mode {st.st_mode & 0o7777:04o}  group {grp.getgrgid(st.st_gid).gr_name}")
        for name in sorted(os.listdir(K.CAP_CRON_DIR)):
            if name in K.CAP_CRON_NAMES:
                print(f"cron   {name:<20} {cron_rule(name)[1]}")
        print(f"outbox {len(os.listdir(K.CAP_OUTBOX))} file(s) in {K.CAP_OUTBOX}")
        return cap(H, ["token-list"], pol)
    if op == "docs-mode" and len(rest) == 2:
        folder, mode = rest
        if folder not in K.CAP_FOLDERS:
            H.die(f"FOLDER must be one of {', '.join(K.CAP_FOLDERS)}.")
        if not MODE_RE.match(mode):
            H.die("MODE must be four octal digits, the first one 0 or 2 (2 = setgid), for example 2770.")
        fd = L.open_dir_nofollow(f"{K.CAP_DOCS}/{folder}")
        try:
            os.fchmod(fd, int(mode, 8))
        finally:
            os.close(fd)
        print(f"{K.CAP_DOCS}/{folder} is now mode {mode}")
        return 0
    if op == "cron-install" and not rest:
        if os.isatty(0):
            H.die("give the job line on standard input, for example:  echo '30 2 * * * svc_docexport /usr/local/clinic/cap/export-docs.sh' | ladm cron-install")
        data = sys.stdin.buffer.read(MAX_STDIN + 1)
        if len(data) > MAX_STDIN:
            H.die("the input is too long.")
        try:
            text = data.decode("ascii")
        except UnicodeDecodeError:
            H.die("only plain ASCII text is accepted.")
        sched, problem = parse_job_line(text)
        if problem:
            print(f"ladm: the job was NOT installed: {problem}", file=sys.stderr)
            return 1
        body = ("# Nightly export of the clinic's letters (installed with ladm).\nSHELL=/bin/sh\nPATH=/usr/bin:/bin\n"
                f"{sched} {K.CAP_JOB_USER} {K.CAP_EXPORT_SCRIPT}\n")
        write_cron("clinic-export", body)
        print(f"installed {K.CAP_CRON_DIR}/clinic-export ({cron_rule('clinic-export')[1]}):")
        sys.stdout.write(body)
        return 0
    if op == "cron-remove" and len(rest) == 1:
        name = need_cron_name(H, rest[0])
        fd = L.open_dir_nofollow(K.CAP_CRON_DIR)
        try:
            os.unlink(name, dir_fd=fd)
        except FileNotFoundError:
            H.die(f"there is no {K.CAP_CRON_DIR}/{name}.", 1)
        finally:
            os.close(fd)
        print(f"removed {K.CAP_CRON_DIR}/{name}")
        return 0
    if op == "cron-restore" and len(rest) == 1:
        name = need_cron_name(H, rest[0], ["clinic-export.cron", "docs-sync", "clinic-logs"])
        with open(K.truth_path(pol["n"])) as f:
            text = json.load(f)["crons"][name]
        write_cron(name, text)
        print(f"restored {K.CAP_CRON_DIR}/{name} as it was originally ({cron_rule(name)[1]})")
        return 0
    if op == "purge-outbox" and not rest:
        fd = L.open_dir_nofollow(K.CAP_OUTBOX)
        n = 0
        try:
            for name in os.listdir(fd):
                st = os.lstat(name, dir_fd=fd)
                if stat.S_ISDIR(st.st_mode):
                    continue
                os.unlink(name, dir_fd=fd)
                n += 1
        finally:
            os.close(fd)
        print(f"deleted {n} file(s) from {K.CAP_OUTBOX}")
        return 0
    if op == "token-list" and not rest:
        table, gone = load_tokens()
        for t in table:
            print(f"credential {t['id']:<13} label={t['label']:<4} scopes={'+'.join(t['scopes']):<12} {'REVOKED' if t['id'] in gone else 'active'}")
        return 0
    if op in ("token-revoke", "token-restore") and len(rest) == 1:
        kid = rest[0]
        table, gone = load_tokens()
        if not KEY_RE.match(kid) or kid not in {t["id"] for t in table}:
            H.die("that is not a key id in the service's list. `ladm token-list` shows them.")
        if op == "token-revoke":
            gone.add(kid)
        else:
            gone.discard(kid)
        save_revoked(gone)
        print(f"{kid} is now {'REVOKED: the service refuses it from its next request' if op == 'token-revoke' else 'active again'}")
        return 0
    H.die("that request is not available. Try: ladm help")
