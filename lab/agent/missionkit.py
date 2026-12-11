"""Shared pieces of the original practical missions E01-E12 and the capstone: the private truth file that the checker reads,
the phase gates, and small builders for fictional clinic data. Everything here is invented; no real people, systems or patients."""
import glob
import json
import os

import ladderlib as L

E_DIR = f"{L.STATE_DIR}/e"


def number(ctx):
    return ctx.level - 300


def truth_path(n):
    return f"{E_DIR}/{n - 300:02d}.json"


def gate_path(n, role):
    return f"{E_DIR}/{n - 300:02d}.{role}.gate"


def begin(ctx):
    """First thing every mission's provision() does: forget a phase gate opened by an earlier attempt."""
    ctx.sys_dir(E_DIR, "root", "root", 0o700)
    for g in glob.glob(f"{E_DIR}/{number(ctx):02d}.*.gate"):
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
ADMINS = {"ex03adm": 303, "ex05adm": 305}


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
