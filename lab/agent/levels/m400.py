"""C34 -- the ORIGINAL capstone (the 34th playable mission; it is not an official Bandit level and not an E-mission).

A fictional clinic's document service had a bad weekend. Records staff cannot save letters, the nightly export stopped, a TEST credential
sits in the repository's history and shows up in the service log from an outside address, and a contractor whose contract ended still
reaches letters through a group and through a scheduled job that copies them into a world-readable folder.

Phase 1 (investigate, the mission account cap34): find the evidence and write ~/incident.txt. `mission-check investigate` opens the second
terminal. Phase 2 (remediate, a SEPARATE administrator account cap34adm): the one validated tool `ladm` changes memberships, folder modes,
cron files, the outbox and the service's credential list. The mission account never receives administrative access.
Phase 3: `mission-check` tests the END STATE with real requests and real logins (the service answers, legitimate credentials work, the
leaked one is refused, staff reach exactly the folders they should, the export job really runs), so switching things off cannot pass.

Everything is invented. The logs are SYNTHETIC (written when the mission is prepared); only the service's own access lines and the export
job's own lines are written live. Addresses are from the ranges reserved for documentation (RFC 5737)."""
import datetime as dt
import hashlib
from http.client import HTTPConnection
import json
import os
import re
import stat
import time

import gitkit
import ladderlib as L
import missionkit as K
from ladderlib import common_checks, std_scope

NUMBER = 400
TITLE = "capstone: the clinic document-service incident (original)"
FINAL_PHASE = ""
ROLES = {"target": None, "admin": "cap34adm"}
GATES = {"admin": K.gate_for("admin")}
PORT = K.CAP_PORT
DATA_DIR = K.CAP_DATA
REPO = "clinic-docs"
ADMIN_HOME = "/home/cap34adm"
PHASE_DONE_NOTE = " The administrator terminal (second terminal) is now open: run  ladm help  there."
ENV = {"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "LANG": "C"}
TOTAL_LETTERS = 14

STAFF = {"cap_amira": ("Amira K.", "clinician (results)"), "cap_boris": ("Boris L.", "billing clerk"),
         "cap_dalia": ("Dalia M.", "records clerk"), "cap_hana": ("Hana R.", "records lead")}
CONTRACTOR_NAME = {"cap_vera": "Vera T.", "cap_wim": "Wim D.", "cap_yara": "Yara S."}
BASE_MEMBERS = {"cap-referrals": ["cap_dalia", "cap_hana"], "cap-results": ["cap_amira"], "cap-billing": ["cap_boris"]}
LETTER_KINDS = {"referrals": ("R", 1000, 6), "results": ("T", 2000, 4), "billing": ("B", 3000, 4)}

EXPORT_SCRIPT_SRC = f"""#!/bin/sh
# Nightly export of the clinic's letters to the archive folder (fictional). Runs as {K.CAP_JOB_USER}.
set -eu
DAY=$(date +%F)
OUT={K.CAP_EXPORT_DIR}/letters-$DAY.txt
LOG={K.CAP_LOG_DIR}/export.log
TOKEN=$(cat /etc/clinic-cap/export.token)
if curl -fsS --max-time 20 -H "Authorization: Bearer $TOKEN" http://127.0.0.1:{PORT}/export -o "$OUT.tmp"; then
  mv "$OUT.tmp" "$OUT"
  echo "$(date '+%F %T') export ok letters=$(grep -c '^LETTER ' "$OUT") file=$OUT" >> "$LOG"
else
  rm -f "$OUT.tmp"
  echo "$(date '+%F %T') export FAILED (the service refused the request or did not answer)" >> "$LOG"
  exit 1
fi
"""
SYNC_SCRIPT_SRC = f"""#!/bin/sh
# Copies the referral letters to the outbox folder "for the courier" (fictional). Runs as whoever calls it.
set -eu
cp -p {K.CAP_DOCS}/referrals/*.txt {K.CAP_OUTBOX}/
chmod 644 {K.CAP_OUTBOX}/*.txt
"""
TRIM_SCRIPT_SRC = f"""#!/bin/sh
# Removes export files older than 30 days (fictional). Runs as {K.CAP_JOB_USER}.
find {K.CAP_EXPORT_DIR} -maxdepth 1 -name 'letters-*.txt' -mtime +30 -delete
"""


def tool(argv, stdin=None):
    import subprocess
    r = subprocess.run(argv, env=ENV, input=stdin, capture_output=True, timeout=20, text=True, cwd="/")
    if r.returncode != 0:
        raise RuntimeError(f"{argv[0]} failed ({r.returncode}): {r.stderr.strip()[:200]}")
    return r.stdout


# ------------------------------------------------------------------ scenario
def scenario(r):
    c = list(K.CAP_CONTRACTORS)
    r.shuffle(c)
    stale, current, other = c
    second = r.choice(["billing", "results"])
    initial = {g: list(m) for g, m in BASE_MEMBERS.items()}
    initial["cap-referrals"].append(stale)
    initial[f"cap-{second}"].append(stale)
    initial["cap-results"].append(current)
    final = {g: sorted(p for p in m if p != stale) for g, m in initial.items()}
    return {"stale": stale, "current": current, "other": other, "second": second,
            "initial": {g: sorted(m) for g, m in initial.items()}, "final": final,
            "end_back": r.randint(30, 45), "ends_in": r.randint(40, 120), "incident_back": r.choice([2, 3]),
            "ext": f"203.0.113.{r.randint(20, 230)}", "scan": f"192.0.2.{r.randint(20, 230)}", "stale_addr": f"198.51.100.{r.randint(20, 230)}"}


def intended(sc, person, folder):
    return person in sc["final"][f"cap-{folder}"]


def make_letters(r):
    out = {}
    for folder, (pre, base, n) in LETTER_KINDS.items():
        ids = [f"{pre}-{base + k}" for k in sorted(r.sample(range(1, 900), n))]
        out[folder] = {lid: letter_body(folder, lid, r) for lid in ids}
    return out


def letter_body(folder, lid, r):
    ref = f"P-{r.randint(10000, 99999)}"
    if folder == "referrals":
        return (f"Referral letter {lid} (invented)\nPatient reference: {ref}\nReferred to: {r.choice(['cardiology', 'dermatology', 'physiotherapy', 'radiology', 'audiology'])}\n"
                f"Please see the patient within {r.choice([2, 4, 6, 8])} weeks.\n")
    if folder == "results":
        return (f"Result summary {lid} (invented)\nPatient reference: {ref}\nTest: {r.choice(['blood panel', 'chest x-ray', 'audiogram', 'urine culture'])}\n"
                f"Outcome: {r.choice(['within the expected range', 'flagged for clinician review'])}\n")
    return (f"Invoice {lid} (invented)\nPatient reference: {ref}\nService: {r.choice(['consultation', 'x-ray', 'physiotherapy session'])}\n"
            f"Amount: {r.randint(20, 400)}.{r.choice(['00', '50'])} (no real currency)\n")


def make_tokens(r):
    out = {}
    for label, scopes in (("ui", ["read"]), ("exp", ["export"]), ("tst", ["read", "export"]), ("old", ["read"])):
        tok = "dsv_" + "".join(r.choice("0123456789abcdef") for _ in range(32))
        sha = hashlib.sha256(tok.encode()).hexdigest()
        out[label] = {"token": tok, "sha256": sha, "id": f"{label}-{sha[:8]}", "scopes": scopes, "label": label}
    return out


# ------------------------------------------------------------------ the repository (the test credential lives in its history)
CLIENT_PY = '''"""Tiny client for the clinic document service (fictional). Reads the service address and the token from a settings file."""
import sys
import urllib.request


def load(path):
    cfg = {}
    for line in open(path):
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            cfg[key.strip()] = value.strip()
    return cfg


def get(cfg, path):
    req = urllib.request.Request(cfg["DOCSVC_URL"] + path, headers={"Authorization": "Bearer " + cfg["DOCSVC_TOKEN"]})
    return urllib.request.urlopen(req, timeout=5).read().decode()


if __name__ == "__main__":
    print(get(load(sys.argv[1] if len(sys.argv) > 1 else "config/example.env"), "/letters?folder=referrals"))
'''


def dev_env(token):
    return f"# local development settings (do not share)\nDOCSVC_URL=http://127.0.0.1:{PORT}\nDOCSVC_TOKEN={token}\n"


def build_history(work, r, toks, found):
    work.commit("Import the document-service client", {
        "client.py": CLIENT_PY,
        "README.md": "# clinic-docs client (fictional)\n\nSmall client for the document service.\nCopy config/example.env to config/dev.env and fill in a token.\n",
        "config/example.env": f"DOCSVC_URL=http://127.0.0.1:{PORT}\nDOCSVC_TOKEN=changeme\n"})
    work.commit("Add local settings for development", {"config/dev.env": dev_env(toks["old"]["token"])})
    found["commit"] = work.commit("Use the new test token in the local settings", {"config/dev.env": dev_env(toks["tst"]["token"])})
    extra = [("Show a clearer message when the service answers 401", {"client.py": CLIENT_PY.replace("timeout=5", "timeout=10")}),
             ("Note the export endpoint in the README", {"README.md": "# clinic-docs client (fictional)\n\nSmall client for the document service.\nCopy config/example.env to config/dev.env and fill in a token.\nEndpoints: /letters, /export.\n"})]
    for msg, files in extra[:r.randint(0, 2)]:
        work.commit(msg, files)
    work.commit("Stop tracking local settings", {".gitignore": "config/dev.env\n"}, remove=["config/dev.env"])
    if r.random() < 0.6:
        work.commit("Describe the settings file in the README", {"README.md": "# clinic-docs client (fictional)\n\nSettings live in config/*.env. Local copies are not committed.\n"})


# ------------------------------------------------------------------ synthetic logs
def stamp(d, h, m, s):
    return dt.datetime(d.year, d.month, d.day, h, m, s)


def syslog_ts(t):
    return t.strftime("%b %d %H:%M:%S").replace(" 0", "  ", 1) if t.day < 10 else t.strftime("%b %d %H:%M:%S")


def build_logs(r, sc, toks, letters, today):
    ids = {f: sorted(letters[f]) for f in letters}
    stale, current = sc["stale"], sc["current"]
    # --- docsvc.log
    rows = []
    for back in range(8, 0, -1):
        day = today - dt.timedelta(days=back)
        if day.weekday() < 5:
            for _ in range(r.randint(4, 7)):
                t = stamp(day, r.randint(8, 16), r.randint(0, 59), r.randint(0, 59))
                if r.random() < 0.5:
                    path = f"/letters?folder={r.choice(K.CAP_FOLDERS)}"
                else:
                    f = r.choice(K.CAP_FOLDERS)
                    path = f"/letters/{f}/{r.choice(ids[f])}"
                rows.append((t, f"src=10.20.0.15 key={toks['ui']['id']} GET {path} 200"))
        if back >= 4:
            rows.append((stamp(day, 2, 30, r.randint(1, 9)), f"src=127.0.0.1 key={toks['exp']['id']} GET /export 200"))
    iday = today - dt.timedelta(days=sc["incident_back"])
    t = stamp(iday, 2, r.randint(5, 15), r.randint(0, 59))
    rows.append((t, f"src={sc['ext']} key={toks['old']['id']} GET /letters?folder=referrals 401"))
    t += dt.timedelta(seconds=7)
    rows.append((t, f"src={sc['ext']} key={toks['tst']['id']} GET /letters?folder=referrals 200"))
    for lid in ids["referrals"]:
        t += dt.timedelta(seconds=r.randint(3, 20))
        rows.append((t, f"src={sc['ext']} key={toks['tst']['id']} GET /letters/referrals/{lid} 200"))
    t += dt.timedelta(seconds=r.randint(5, 30))
    rows.append((t, f"src={sc['ext']} key={toks['tst']['id']} GET /export 200"))
    sday = today - dt.timedelta(days=sc["incident_back"] + 1)
    t = stamp(sday, 4, r.randint(0, 40), r.randint(0, 59))
    for path in ["/letters?folder=referrals", "/export"] * 4:
        t += dt.timedelta(seconds=r.randint(1, 4))
        rows.append((t, f"src={sc['scan']} key=- GET {path} 401"))
    rows.sort()
    docsvc = "".join(f"{t:%Y-%m-%d %H:%M:%S} {text}\n" for t, text in rows)
    # --- auth.log (synthetic, in the usual sshd/syslog shape)
    arows = []
    port = lambda: r.randint(40000, 60000)  # noqa: E731
    for back in range(14, 0, -1):
        day = today - dt.timedelta(days=back)
        if day.weekday() < 5:
            for p in ["cap_amira", "cap_boris", "cap_dalia", "cap_hana", current]:
                arows.append((stamp(day, 7, r.randint(40, 59), r.randint(0, 59)) + dt.timedelta(minutes=r.randint(0, 40)),
                              f"sshd[{r.randint(1000, 4000)}]: Accepted publickey for {p} from 10.20.0.{r.randint(20, 60)} port {port()} ssh2"))
    for back in sorted(r.sample(range(1, 13), 4)):
        day = today - dt.timedelta(days=back)
        arows.append((stamp(day, r.choice([1, 2, 3, 23]), r.randint(0, 59), r.randint(0, 59)),
                      f"sshd[{r.randint(1000, 4000)}]: Accepted publickey for {stale} from {sc['stale_addr']} port {port()} ssh2"))
    for _ in range(14):
        day = today - dt.timedelta(days=r.randint(1, 13))
        arows.append((stamp(day, r.randint(0, 23), r.randint(0, 59), r.randint(0, 59)),
                      f"sshd[{r.randint(1000, 4000)}]: Failed password for invalid user {r.choice(['admin', 'root', 'test', 'oracle'])} from {sc['scan']} port {port()} ssh2"))
    arows.sort()
    auth = "".join(f"{syslog_ts(t)} clinicdocs {text}\n" for t, text in arows)
    # --- cron.log (what `grep CRON /var/log/syslog` would show; the nightly export stops after the last good night)
    crows = []
    for back in range(30, 3, -1):
        day = today - dt.timedelta(days=back)
        crows.append((stamp(day, 2, 30, 1), f"CRON[{r.randint(1000, 9000)}]: ({K.CAP_JOB_USER}) CMD ({K.CAP_EXPORT_SCRIPT})"))
    for back in range(30, 0, -1):
        day = today - dt.timedelta(days=back)
        crows.append((stamp(day, 3, 15, 1), f"CRON[{r.randint(1000, 9000)}]: ({K.CAP_JOB_USER}) CMD ({K.CAP_BIN}/trim-export.sh)"))
    for back in range(6, -1, -1):
        day = today - dt.timedelta(days=back)
        for h in range(24):
            if back == 0 and h > 5:
                break
            if back == 6 and h < 9:
                continue
            crows.append((stamp(day, h, 17, 1), f"CRON[{r.randint(1000, 9000)}]: ({stale}) CMD ({K.CAP_SYNC_SCRIPT})"))
    crows.sort()
    cron = "".join(f"{syslog_ts(t)} clinicdocs {text}\n" for t, text in crows)
    # --- export.log
    erows = []
    for back in range(30, 3, -1):
        day = today - dt.timedelta(days=back)
        erows.append(f"{day:%Y-%m-%d} 02:30:0{r.randint(1, 9)} export ok letters={TOTAL_LETTERS} file={K.CAP_EXPORT_DIR}/letters-{day:%Y-%m-%d}.txt\n")
    return docsvc, auth, cron, "".join(erows)


def export_text(letters, day):
    out = [f"# export {day:%Y-%m-%d} 02:30 letters={TOTAL_LETTERS}\n"]
    for f in K.CAP_FOLDERS:
        for lid in sorted(letters[f]):
            out.append(f"LETTER {f}/{lid}\n{letters[f][lid]}--\n")
    return "".join(out)


def untrack(ctx, *paths):
    ctx.files = [f for f in ctx.files if f["path"] not in paths]


# ------------------------------------------------------------------ provisioning
def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("c34")
    sc = scenario(r)
    letters = make_letters(r)
    toks = make_tokens(r)
    today = dt.date.today()
    stale = sc["stale"]
    # what an earlier attempt (and `ladm`) may have left: cron files and the outbox are not tracked by the manifest
    for name in K.CAP_CRON_NAMES + [".clinic-export.tmp", ".docs-sync.tmp", ".clinic-logs.tmp", ".clinic-export.cron.tmp"]:
        try:
            os.unlink(f"{K.CAP_CRON_DIR}/{name}")
        except FileNotFoundError:
            pass
    # accounts: real memberships, a usable (random, never shown) password so that locking means something, no expiry
    for g, members in sc["initial"].items():
        tool(["/usr/bin/gpasswd", "-M", ",".join(members), g])
    hashes = []
    for p in K.CAP_PEOPLE:
        h = tool(["/usr/bin/openssl", "passwd", "-6", "-stdin"], stdin=os.urandom(24).hex() + "\n").strip()
        hashes.append(f"{p}:{h}")
        tool(["/usr/bin/chage", "-E", "-1", p])
    tool(["/usr/sbin/chpasswd", "-e"], stdin="\n".join(hashes) + "\n")
    # folders and letters (the symptom "staff cannot save" is the folder's mode: group members may read and enter, not create)
    ctx.sys_dir("/srv/clinic", "root", "root", 0o755)
    ctx.sys_dir(K.CAP_TOP, "root", "root", 0o755)
    ctx.sys_dir(K.CAP_DOCS, "root", "root", 0o755)
    for f in K.CAP_FOLDERS:
        ctx.sys_dir(f"{K.CAP_DOCS}/{f}", "root", f"cap-{f}", 0o750 if f == "referrals" else 0o2770, wipe=True)
        for lid, text in letters[f].items():
            ctx.sys_write(f"{K.CAP_DOCS}/{f}/{lid}.txt", text, "root", f"cap-{f}", 0o660)
    # the outbox: a copy of every referral letter, readable by everybody, made by the stale contractor's scheduled job
    ctx.sys_dir(K.CAP_OUTBOX, stale, stale, 0o755, wipe=True)
    for lid, text in letters["referrals"].items():
        # owner and group exactly as the copy script leaves them (cp -p as the contractor keeps the letter's group), so that the
        # checker running that script later does not change what the health check compares
        ctx.sys_write(f"{K.CAP_OUTBOX}/{lid}.txt", text, stale, "cap-referrals", 0o644)
    # the export job: account home (the archive folder), script, token file, earlier exports
    ctx.sys_dir(K.CAP_EXPORT_DIR, K.CAP_JOB_USER, K.CAP_JOB_USER, 0o750, wipe=True)
    for back in range(9, 3, -1):
        day = today - dt.timedelta(days=back)
        ctx.sys_write(f"{K.CAP_EXPORT_DIR}/letters-{day:%Y-%m-%d}.txt", export_text(letters, day), K.CAP_JOB_USER, K.CAP_JOB_USER, 0o640)
        untrack(ctx, f"{K.CAP_EXPORT_DIR}/letters-{day:%Y-%m-%d}.txt")
    ctx.sys_write(K.CAP_EXPORT_SCRIPT, EXPORT_SCRIPT_SRC, "root", "root", 0o755)
    ctx.sys_write(K.CAP_SYNC_SCRIPT, SYNC_SCRIPT_SRC, "root", "root", 0o755)
    ctx.sys_write(f"{K.CAP_BIN}/trim-export.sh", TRIM_SCRIPT_SRC, "root", "root", 0o755)
    ctx.sys_write("/etc/clinic-cap/export.token", toks["exp"]["token"] + "\n", K.CAP_JOB_USER, K.CAP_JOB_USER, 0o400)
    # the scheduled jobs. The legitimate export job sits in a file whose name has a dot: cron ignores such files in /etc/cron.d.
    header = "SHELL=/bin/sh\nPATH=/usr/bin:/bin\n"
    crons = {
        "clinic-export.cron": f"# nightly export of the letters to the archive folder\n{header}30 2 * * * {K.CAP_JOB_USER} {K.CAP_EXPORT_SCRIPT}\n",
        "docs-sync": f"# copy the referral letters for the courier\n{header}17 * * * * {stale} {K.CAP_SYNC_SCRIPT}\n",
        "clinic-logs": f"# remove old export files\n{header}15 3 * * * {K.CAP_JOB_USER} {K.CAP_BIN}/trim-export.sh\n",
    }
    for name, text in crons.items():
        ctx.sys_write(f"{K.CAP_CRON_DIR}/{name}", text, "root", "root", 0o644)
    # the service: its own copy of the letters, the credential table (hashes only) and the revocation list
    ctx.sys_dir(L.SVC_DATA, "root", "root", 0o755)
    ctx.sys_dir(DATA_DIR, "ladsvc", "ladsvc", 0o700, wipe=True)
    ctx.sys_dir(f"{DATA_DIR}/docs", "ladsvc", "ladsvc", 0o700)
    for f in K.CAP_FOLDERS:
        ctx.sys_dir(f"{DATA_DIR}/docs/{f}", "ladsvc", "ladsvc", 0o700)
        for lid, text in letters[f].items():
            ctx.sys_write(f"{DATA_DIR}/docs/{f}/{lid}.txt", text, "ladsvc", "ladsvc", 0o600)
    table = [{"id": t["id"], "label": t["label"], "sha256": t["sha256"], "scopes": t["scopes"]} for t in toks.values()]
    ctx.sys_write(f"{DATA_DIR}/revoked.json", json.dumps([toks["old"]["id"]]) + "\n", "ladsvc", "ladsvc", 0o600)
    ctx.sys_write(f"{DATA_DIR}/tokens.json", json.dumps(table) + "\n", "ladsvc", "ladsvc", 0o600)
    untrack(ctx, f"{DATA_DIR}/revoked.json")
    # logs
    docsvc, auth, cron, export = build_logs(r, sc, toks, letters, today)
    ctx.sys_dir(K.CAP_LOG_DIR, "root", "root", 0o755, wipe=True)
    ctx.sys_write(f"{K.CAP_LOG_DIR}/docsvc.log", docsvc, "ladsvc", "ladsvc", 0o644)
    ctx.sys_write(f"{K.CAP_LOG_DIR}/export.log", export, K.CAP_JOB_USER, K.CAP_JOB_USER, 0o644)
    ctx.sys_write(f"{K.CAP_LOG_DIR}/auth.log", auth, "root", "root", 0o644)
    ctx.sys_write(f"{K.CAP_LOG_DIR}/cron.log", cron, "root", "root", 0o644)
    untrack(ctx, f"{K.CAP_LOG_DIR}/docsvc.log", f"{K.CAP_LOG_DIR}/export.log")        # these two keep growing, by design
    ctx.service("c34", {"script": "docsvc.py", "port": PORT, "ports": [PORT], "data_dir": DATA_DIR, "log": f"{K.CAP_LOG_DIR}/docsvc.log",
                        "tokens": table})
    # the repository in the learner's home (the live test token is in an old commit; the work tree no longer shows it)
    found = {}
    gitkit.build_worktree_repo(ctx.user, REPO, lambda work: build_history(work, r, toks, found))
    # people.csv (an HR extract) and the ticket
    rows = ["account,name,role,status,contract_end"]
    for p, (name, role) in STAFF.items():
        rows.append(f"{p},{name},{role},employee,")
    end = today - dt.timedelta(days=sc["end_back"])
    rows.append(f"{stale},{CONTRACTOR_NAME[stale]},records contractor,contract ended,{end:%Y-%m-%d}")
    rows.append(f"{sc['current']},{CONTRACTOR_NAME[sc['current']]},results data entry contractor,contract active,{today + dt.timedelta(days=sc['ends_in']):%Y-%m-%d}")
    rows.append(f"{sc['other']},{CONTRACTOR_NAME[sc['other']]},front desk temp,employee (no access to the letters),")
    ctx.write_file(f"{ctx.home}/people.csv", "\n".join([rows[0], *sorted(rows[1:])]) + "\n", ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{ctx.home}/TICKET.txt", ticket_text(), ctx.user, ctx.user, 0o640)
    ctx.sys_dir(ADMIN_HOME, "cap34adm", "cap34adm", 0o750, wipe=True)
    ctx.sys_write(f"{ADMIN_HOME}/ADMIN.txt",
                  "Administrator terminal for the capstone (the ticket and the checker are in the first terminal).\n\n"
                  "You have exactly one administrative tool here:   ladm help\n"
                  "It can change the seven fictional accounts' group memberships, lock and expire them, set the mode of the three letter folders,\n"
                  "install the one export cron file, remove or restore the four cron files of this incident, empty the outbox and revoke or\n"
                  "restore credentials of the document service. It cannot do anything else and it cannot name anything else.\n"
                  "Everything it does can be undone with another request, so a slip does not cost you the investigation.\n"
                  "When you are done, go back to the first terminal and run  mission-check.\n", "cap34adm", "cap34adm", 0o640)
    K.write_truth(ctx, {"scenario": sc, "tokens": toks, "letters": {f: sorted(letters[f]) for f in letters}, "commit": found["commit"],
                        "crons": crons, "cron_sha": {n: hashlib.sha256(t.encode()).hexdigest() for n, t in crons.items()}})


def ticket_text():
    return f"""Incident INC-2417 (fictional): the clinic's document service, Monday morning
=====================================================================================
This is the ORIGINAL capstone of ShellLadder. It is not an official OverTheWire Bandit level. Everything here is invented: the clinic,
the people, the letters, the addresses (documentation ranges) and the logs (SYNTHETIC: written when the mission was prepared; only the
service's own access lines and the export job's own lines are written live).

WHAT PEOPLE REPORTED
  1. Records staff cannot save new letters in the referrals folder since Friday.
  2. The nightly export to the archive stopped on Friday: the archive folder shows nothing new.
  3. The security officer says a TEST credential for the document service was committed to the project's repository some time ago,
     and that the service log shows it used from an address outside the clinic. A contractor whose contract has ended may also still
     be reaching letters.

WHAT YOU HAVE (this terminal: account cap34, no administrative rights)
  ~/{REPO}                      the service's client repository (a normal git work tree)
  ~/people.csv                   an HR extract: who is staff, who is a contractor, and when contracts end
  {K.CAP_DOCS}/referrals, results, billing   the letters; each folder belongs to a Linux group (cap-referrals, cap-results, cap-billing)
  {K.CAP_LOG_DIR}/   auth.log, docsvc.log, export.log, cron.log
  /etc/cron.d, {K.CAP_BIN}      the scheduled jobs and the scripts they run
  {K.CAP_OUTBOX}   a folder the courier collects from
  the service    http://127.0.0.1:{PORT}   GET /health   GET /letters?folder=NAME   GET /export   (header: Authorization: Bearer TOKEN)
  act as the fictional people:  sudo -u cap_hana ls {K.CAP_DOCS}/referrals   (your account may run only id, ls, cat, test, touch and tee)

PHASE 1  INVESTIGATE (this terminal). Find the evidence and write ~/incident.txt, one line each, like this:
    contractor: ACCOUNT          the person whose contract has ended and who still has access
    cannot-save: FOLDER          the folder where staff cannot create letters
    unintended-job: NAME         the scheduled job that should not exist (its file name in /etc/cron.d)
    broken-job: NAME             the legitimate job that does not run (its file name in /etc/cron.d)
    commit: HASH                 the first commit (at least 7 characters) that contains the live test credential
    leaked-key: KEYID            the key id the service log shows for that credential, for example  tst-1234abcd
    source-address: ADDRESS      the outside address that used it successfully
  Tools you may need: git log -p -- PATH, git show, grep -r, sha256sum (hash a token WITHOUT a trailing newline:  printf %s TOKEN | sha256sum),
  curl, getent group, ls -l, cat /etc/cron.d/*, man 8 cron.   Then run:   mission-check investigate
  When it passes, the second terminal (administrator) opens.

PHASE 2  REMEDIATE (second terminal, account cap34adm). Run  ladm help  there. Restore what is legitimate, remove what is not,
  revoke the exposed credential. Do not switch things off to make the problem go away: the checker makes real requests and real logins.

PHASE 3  VERIFY (either terminal). Run  mission-check . It prints a confirmation code only when every check passes. Submit the code in the page.

OPTIONAL, ON PAPER: write the incident summary the clinic's manager would want: what happened, what you saw as evidence, what you changed,
what you checked afterwards and what you would do next. (The page offers a card you can copy to paper; there is no notes editor.)
"""


# ------------------------------------------------------------------ checker
def http(method, path, token=None):
    c = HTTPConnection("127.0.0.1", PORT, timeout=5)
    try:
        c.request(method, path, headers={"Authorization": f"Bearer {token}"} if token else {})
        r = c.getresponse()
        return r.status, r.read().decode("utf-8", "replace")
    except OSError:
        return 0, ""
    finally:
        c.close()


def active_cron_jobs():
    """Jobs the real cron would load from /etc/cron.d, using the rules in `man 8 cron` (verified in this lab): the name may contain
    only letters, digits, underscore and hyphen; the file must be a regular file owned by root and not writable by group or others."""
    jobs = []
    for name in sorted(os.listdir(K.CAP_CRON_DIR)):
        if not re.fullmatch(r"[A-Za-z0-9_-]+", name):
            continue
        path = f"{K.CAP_CRON_DIR}/{name}"
        st = os.lstat(path)
        if not stat.S_ISREG(st.st_mode) or st.st_uid != 0 or st.st_mode & 0o022:
            continue
        with open(path) as f:
            for raw in f.read().splitlines():
                line = raw.strip()
                if not line or line.startswith("#") or re.match(r"^[A-Za-z_][A-Za-z0-9_]*\s*=", line):
                    continue
                parts = line.split(None, 6)
                if len(parts) == 7:
                    jobs.append({"file": name, "schedule": " ".join(parts[:5]), "user": parts[5], "command": parts[6].strip()})
    return jobs


def parse_incident(text):
    out = {}
    for line in (text or "").splitlines():
        m = re.match(r"^\s*([A-Za-z-]+)\s*:\s*(.*?)\s*$", line)
        if m:
            out[m.group(1).lower()] = m.group(2)
    return out


def base(value):
    return os.path.basename((value or "").strip().rstrip("/"))


def probe_write(v, person, folder):
    path = f"{K.CAP_DOCS}/{folder}/.probe-{os.urandom(4).hex()}"
    ok = v.run_as(person, ["/usr/bin/touch", path])[0] == 0
    if ok:
        v.run_as(person, ["/bin/rm", "-f", "--", path])
    return ok


def probe_read(v, person, folder, lid):
    return v.run_as(person, ["/usr/bin/head", "-c", "8", "--", f"{K.CAP_DOCS}/{folder}/{lid}.txt"])[0] == 0


def verify(v, phase):
    d = v.data
    sc, toks = d["scenario"], d["tokens"]
    stale = sc["stale"]
    if phase == "investigate":
        text = v.read(f"{v.home}/incident.txt")
        v.check("~/incident.txt exists", text is not None, "Write one line per finding, as shown in the ticket (TICKET.txt).")
        f = parse_incident(text)
        commit = (f.get("commit") or "").lower()
        v.check("contractor: the account whose contract has ended and who still has access", f.get("contractor", "").lower() == stale,
                "people.csv says whose contract ended; getent group shows who is still in a group.")
        v.check("cannot-save: the folder where staff cannot create letters", base(f.get("cannot-save")).lower() == "referrals",
                "ls -ld on the three folders, then think about what group members need to create a file.")
        v.check("unintended-job: the scheduled job that should not exist", base(f.get("unintended-job")) == "docs-sync",
                "Look at who each job runs as and what its script copies, and where to.")
        v.check("broken-job: the legitimate job that does not run", base(f.get("broken-job")) == "clinic-export.cron",
                "Which job has no log lines since Friday, and why would cron skip a file? man 8 cron.")
        v.check("commit: the first commit that contains the live test credential", bool(re.fullmatch(r"[0-9a-f]{7,40}", commit)) and d["commit"].startswith(commit),
                "git log -p -- config/dev.env shows every version of the settings file. More than one token is in there: which one does the service accept? Which commit put THAT one there?")
        v.check("leaked-key: the key id the service log shows for that credential", f.get("leaked-key", "").strip() == toks["tst"]["id"],
                "printf %s TOKEN | sha256sum: the key id is the label, a hyphen and the first 8 characters of that hash. echo adds a newline and gives a different hash.")
        v.check("source-address: the outside address that used it successfully", f.get("source-address", "").strip() == sc["ext"],
                "In docsvc.log, which address got status 200 with that key? An address that only got 401 is a different story.")
        if all(ok for _, ok, _ in v.results):
            v.open_gate("admin")
        return
    # ---- final phase
    v.check("the investigation phase has passed (the administrator terminal was opened)", os.path.exists(K.gate_path(v.n, "admin")),
            "Run  mission-check investigate  first.")
    st, _ = http("GET", "/health")
    v.check("the document service answers", st == 200, f"GET /health gave {st}")
    st, body = http("GET", "/letters?folder=referrals", toks["ui"]["token"])
    n_ref = len(d["letters"]["referrals"])
    ok = st == 200 and f'"count": {n_ref}' in body
    v.check("a legitimate credential (the records web tool's) still lists the referral letters", ok,
            f"status {st}. Did something switch the service off, or revoke a credential that is still needed?")
    st, body = http("GET", "/export", toks["exp"]["token"])
    v.check("the export job's credential still works against the service", st == 200 and body.count("\nLETTER ") == TOTAL_LETTERS,
            f"status {st}. Only the exposed test credential should have been revoked.")
    refused = [p for p in ("/letters?folder=referrals", "/export") if http("GET", p, toks["tst"]["token"])[0] != 401]
    v.check("the exposed test credential is refused by the service (status 401)", not refused,
            "Still accepted for: " + ", ".join(refused) + ". The leaked key id is in the service log; `ladm token-list` shows the table.")
    st = http("GET", "/letters?folder=referrals", toks["old"]["token"])[0]
    v.check("the credential that was already retired earlier stays refused", st == 401, f"status {st}: it was restored by mistake (ladm token-revoke).")
    # people and folders: fresh logins, so the account's CURRENT groups apply
    bad = []
    people = list(K.CAP_PEOPLE) + ["cap34", "cap34adm"]
    for p in people:
        for f in K.CAP_FOLDERS:
            want = intended(sc, p, f)
            lid = d["letters"][f][0]
            got_r, got_w = probe_read(v, p, f, lid), probe_write(v, p, f)
            if got_r != want or got_w != want:
                bad.append(f"{p} on {f}: should be {'able to read and write' if want else 'refused'}, can {'read' if got_r else 'not read'} and {'write' if got_w else 'not write'}")
    v.check("every person reaches exactly the folders they should (read and create files, in a fresh login); nobody else reaches any", not bad, "\n".join(bad[:6]))
    v.check("the contractor whose contract ended has a locked password and an expired account", K.locked(stale) and K.expired(stale),
            "Locking stops password logins; an expiry date applies to every login method AND to cron jobs (checked in this lab).")
    others = [p for p in K.CAP_PEOPLE if p != stale]
    v.check("nobody else was locked or expired", not any(K.locked(p) or K.expired(p) for p in others), ", ".join(p for p in others if K.locked(p) or K.expired(p)))
    # scheduled jobs
    jobs = active_cron_jobs()
    sync = [j["file"] for j in jobs if "sync-referrals" in j["command"]]
    v.check("no scheduled job copies the referral letters to the outbox any more", not sync, "Still active: " + ", ".join(sync))
    outbox = sorted(n for n in os.listdir(K.CAP_OUTBOX))
    v.check("the outbox holds no copy of any letter", not outbox, f"{len(outbox)} file(s) are still there, readable by everybody.")
    before = set(os.listdir(K.CAP_OUTBOX))
    rc, _o, _e = v.run_as(stale, [K.CAP_SYNC_SCRIPT], cwd="/")
    after = set(os.listdir(K.CAP_OUTBOX))
    for name in after - before:
        try:
            os.unlink(f"{K.CAP_OUTBOX}/{name}")
        except OSError:
            pass
    v.check("the copy script, run as the contractor, can no longer copy anything", rc != 0 and not (after - before),
            "It still copied the letters: the account can still read the referrals folder.")
    exp = [j for j in jobs if K.CAP_EXPORT_SCRIPT in j["command"]]
    exp_ok = len(exp) == 1 and exp[0]["user"] == K.CAP_JOB_USER and exp[0]["command"] == K.CAP_EXPORT_SCRIPT
    v.check("exactly one export job is active (one that cron really loads), as the export account, running the export script", exp_ok,
            f"active export jobs: {[(j['file'], j['user']) for j in exp] or 'none'}. A file in /etc/cron.d whose name contains a dot is ignored by cron.")
    if exp_ok:
        day = time.strftime("%Y-%m-%d")
        target = f"{K.CAP_EXPORT_DIR}/letters-{day}.txt"
        try:
            os.unlink(target)
        except OSError:
            pass
        rc, _o, err = v.run_as(K.CAP_JOB_USER, ["/bin/sh", "-c", exp[0]["command"]], cwd=K.CAP_EXPORT_DIR,
                               env={"SHELL": "/bin/sh", "PATH": "/usr/bin:/bin"}, timeout=40)
        try:
            with open(target) as f:
                n = sum(1 for line in f if line.startswith("LETTER "))
        except OSError:
            n = -1
        v.check("the export job, run exactly as cron would run it, writes today's export with every letter", rc == 0 and n == TOTAL_LETTERS,
                f"exit status {rc}, letters in the file: {n}. {err.strip()[:120]}")
    else:
        v.check("the export job, run exactly as cron would run it, writes today's export with every letter", False, "No valid job to run yet.")
    try:
        with open(f"{K.CAP_CRON_DIR}/clinic-logs") as f:
            same = hashlib.sha256(f.read().encode()).hexdigest() == d["cron_sha"]["clinic-logs"]
    except OSError:
        same = False
    v.check("the unrelated clean-up job was left as it was", same, "It was removed or changed. `ladm cron-restore clinic-logs` puts it back.")


# ------------------------------------------------------------------ scope and health
def scope(ctx):
    return std_scope(ctx, recreated=[
        "~/TICKET.txt, ~/people.csv and the repository ~/clinic-docs (rebuilt, so the history is new)",
        "the three letter folders, their groups' memberships, the seven fictional accounts' passwords and expiry, the outbox and the export folder",
        "the four cron files of this incident, the scripts they run, the export token, the synthetic logs and the document service's data",
        "the administrator account's home (/home/cap34adm)"])


def checks(ctx, manifest):
    import services as svc
    extra = [svc.service_check("c34", "The clinic document service answers on 127.0.0.1"), *[c for c in svc.infra_checks() if c["id"] == "cron"]]
    ok = os.path.isdir(f"{ctx.home}/{REPO}/.git")
    extra.append(L.check("repo", "The repository ~/clinic-docs is present", "infrastructure", "ok" if ok else "fail", "" if ok else "Use 'Reset this level'."))
    return common_checks(ctx, manifest, readable=["TICKET.txt", "people.csv"], extra=extra)
