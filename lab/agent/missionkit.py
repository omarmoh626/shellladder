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
