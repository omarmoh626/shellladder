"""Shared pieces of the original practical missions E01-E12 and the capstone: the private truth file that the checker reads,
the phase gates, and small builders for fictional clinic data. Everything here is invented; no real people, systems or patients."""
import glob
import json
import os
import time

import ladderlib as L

E_DIR = f"{L.STATE_DIR}/e"


CAPSTONE = 400                                  # the original capstone (app id C34). Its own number, so it never aliases an E-mission.


def slot(n):
    """Two-digit file stem of a mission: E01-E12 are 01-12 (mission numbers 301-312), the capstone is 34 (number 400)."""
    return 34 if n == CAPSTONE else n - 300


def number(ctx):
    return slot(ctx.level)


def truth_path(n):
    return f"{E_DIR}/{slot(n):02d}.json"


def gate_path(n, role):
    return f"{E_DIR}/{slot(n):02d}.{role}.gate"


def begin(ctx):
    """First thing every mission's provision() does: forget a phase gate opened by an earlier attempt."""
    ctx.sys_dir(E_DIR, "root", "root", 0o700)
    for g in glob.glob(f"{E_DIR}/{slot(ctx.level):02d}.*.gate"):
        try:
            os.remove(g)
        except OSError:
            pass


def write_truth(ctx, data):
    """What the checker needs and a learner must never read: the answer and the mission's hidden facts. Root only (0600)."""
    body = dict(data, answer=ctx.secrets["answer"])
    ctx.sys_write(truth_path(ctx.level), json.dumps(body, indent=1) + "\n", "root", "root", 0o600)


def gate_for(role):
    return lambda n: gate_path(n, role)


# ---- E03 and E05: fictional people, groups and the separate administrator accounts (created at image build time, fixed IDs)
JML_PEOPLE = ["jml_amira", "jml_boris", "jml_dalia", "jml_emeka", "jml_farah", "jml_goran", "jml_hana", "jml_ivo"]
JML_HOME_DEPT = {"jml_amira": "pharmacy", "jml_boris": "pharmacy", "jml_dalia": "nursing", "jml_emeka": "nursing",
                 "jml_farah": "helpdesk", "jml_goran": "helpdesk", "jml_hana": "records", "jml_ivo": "facilities"}
JML_DEPTS = ["pharmacy", "nursing", "helpdesk", "records", "facilities"]
JML_GROUPS = [f"jml-{d}" for d in JML_DEPTS]
SC_PEOPLE = ["sc_amira", "sc_dalia", "sc_farah", "sc_goran", "sc_hana"]
SC_OPERATORS = ["sc_farah", "sc_goran"]
SC_GROUP = "sc-helpdesk"
SC_SERVICE = "svc_clinic"
SC_BIN = "/usr/local/clinic/bin"
SC_DROPIN = "/etc/sudoers.d/clinic-helpdesk"        # no dot in the name: sudo silently ignores sudoers.d files whose names contain one
ADMINS = {"ex03adm": 303, "ex05adm": 305, "cap34adm": CAPSTONE}

# ---- capstone (C34): fictional people, folders and the one job account (created at image build time, fixed IDs)
CAP_PEOPLE = ["cap_amira", "cap_boris", "cap_dalia", "cap_hana", "cap_vera", "cap_wim", "cap_yara"]
CAP_CONTRACTORS = ["cap_vera", "cap_wim", "cap_yara"]
CAP_FOLDERS = ["referrals", "results", "billing"]
CAP_GROUPS = [f"cap-{f}" for f in CAP_FOLDERS]
CAP_JOB_USER = "svc_docexport"
CAP_TOP = "/srv/clinic/cap"
CAP_DOCS = f"{CAP_TOP}/docs"
CAP_OUTBOX = f"{CAP_TOP}/outbox"
CAP_EXPORT_DIR = f"{CAP_TOP}/export"
CAP_BIN = "/usr/local/clinic/cap"
CAP_EXPORT_SCRIPT = f"{CAP_BIN}/export-docs.sh"
CAP_SYNC_SCRIPT = f"{CAP_BIN}/sync-referrals.sh"
CAP_LOG_DIR = "/var/log/clinic-docs"             # not under /var/log/clinic: E05 owns and wipes that folder
CAP_PORT = 8134
CAP_DATA = f"{L.SVC_DATA}/c34"                    # the document service's private data (credential table, revocation list, its copy of the letters)
CAP_CRON_DIR = "/etc/cron.d"
CAP_CRON_NAMES = ["clinic-export.cron", "clinic-export", "docs-sync", "clinic-logs"]   # the only cron.d names the capstone's tool can touch


def procs_of(uid):
    """[(pid, starttime, [gids])] for every process whose real UID is `uid` (read from /proc/PID/status and /proc/PID/stat)."""
    out = []
    for ent in os.listdir("/proc"):
        if not ent.isdigit():
            continue
        try:
            with open(f"/proc/{ent}/status") as f:
                st = f.read()
            real = groups = None
            for line in st.splitlines():
                if line.startswith("Uid:"):
                    real = int(line.split()[1])
                elif line.startswith("Groups:"):
                    groups = [int(x) for x in line.split()[1:]]
            if real != uid:
                continue
            with open(f"/proc/{ent}/stat") as f:
                tail = f.read().rsplit(")", 1)[1].split()
            if tail[0] == "Z":
                continue
            out.append((int(ent), int(tail[19]), groups or []))
        except (OSError, ValueError, IndexError):
            continue
    return out


def shadow(person):
    """The account's row of /etc/shadow as a list of fields, or None."""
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
