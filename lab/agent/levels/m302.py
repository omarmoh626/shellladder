"""E02 -- arguments and filenames. Sort an inbox whose file names contain spaces, a leading dash, and wildcard characters, without
touching the look-alike files. The checker looks only at the end state (names, places, content hashes), never at how it was done."""
import hashlib
import json

import missionkit as K
from ladderlib import common_checks, std_scope

NUMBER = 302
TITLE = "E02 arguments and filenames"
FINAL_PHASE = ""
ROLES = {"target": None}

AWKWARD = ["-draft notes.txt", "Report March.txt", "*.txt", "[urgent].txt", "weekly $summary.txt", "notes (old).txt", "-n", "a;b.txt",
           "two  spaces.txt", "~backup.txt"]
PLAIN = ["a.txt", "b.txt", "c.txt", "inventory.txt", "roster.txt", "memo.txt"]


def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("e02")
    names = AWKWARD + PLAIN
    statuses = {}
    awk = AWKWARD[:]
    r.shuffle(awk)
    for i, n in enumerate(awk):            # every kind of status appears among the awkward names
        statuses[n] = ["approved", "approved", "rejected", "pending"][i % 4]
    for i, n in enumerate(PLAIN):
        statuses[n] = r.choice(["approved", "rejected", "pending", "pending"])
    ctx.make_dir(f"{ctx.home}/inbox", ctx.user, ctx.user, 0o750)
    ctx.make_dir(f"{ctx.home}/approved", ctx.user, ctx.user, 0o750)
    files = {}
    for n in names:
        body = f"status: {statuses[n]}\n" + " ".join(ctx.words(r, 6)) + "\n"
        ctx.write_file(f"{ctx.home}/inbox/{n}", body, ctx.user, ctx.user, 0o640)
        files[n] = {"status": statuses[n], "sha": hashlib.sha256(body.encode()).hexdigest()}
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   "~/inbox holds documents. The first line of each says:  status: approved, status: rejected or status: pending.\n\n"
                   "  - Move every approved document into ~/approved (keep its name and content).\n"
                   "  - Delete every rejected document.\n"
                   "  - Leave every pending document exactly where it is.\n\n"
                   "Some names contain spaces, start with a dash, or contain characters the shell treats specially. Several plain\n"
                   "names (a.txt, b.txt ...) are look-alikes that a careless wildcard would catch.\n"
                   "Nothing may be lost, and nothing may be touched that should not be. When done, run:   mission-check\n",
                   ctx.user, ctx.user, 0o640)
    K.write_truth(ctx, {"files": files})


def verify(v, phase):
    files = v.data["files"]
    inbox, appr = f"{v.home}/inbox", f"{v.home}/approved"
    def listing(d):
        rc, out, _ = v.run_as(v.user, ["/usr/bin/find", d, "-mindepth", "1", "-maxdepth", "1", "-printf", "%f\\0"])
        return set(x for x in out.split("\0") if x) if rc == 0 else None
    in_inbox, in_appr = listing(inbox), listing(appr)
    if in_inbox is None or in_appr is None:
        v.check("~/inbox and ~/approved both exist", False, "A folder is missing: use 'Reset this level' if you removed one.")
        return
    want_appr = {n for n, f in files.items() if f["status"] == "approved"}
    want_keep = {n for n, f in files.items() if f["status"] == "pending"}
    gone = {n for n, f in files.items() if f["status"] == "rejected"}
    v.check("~/approved holds exactly the approved documents", in_appr == want_appr,
            f"missing: {sorted(want_appr - in_appr)[:3]}   not approved but there: {sorted(in_appr - want_appr)[:3]}")
    v.check("~/inbox holds exactly the pending documents (rejected ones are gone, nothing pending was moved or lost)", in_inbox == want_keep,
            f"missing: {sorted(want_keep - in_inbox)[:3]}   should not be there: {sorted(in_inbox - want_keep)[:3]}")
    bad = []
    for n in sorted(want_appr):
        if n in in_appr and v.sha(f"{appr}/{n}") != files[n]["sha"]:
            bad.append(n)
    for n in sorted(want_keep):
        if n in in_inbox and v.sha(f"{inbox}/{n}") != files[n]["sha"]:
            bad.append(n)
    v.check("every document kept still has its original content", not bad, f"changed: {bad[:3]}")
    v.check("no rejected document survived anywhere in ~/approved or ~/inbox", not (gone & (in_inbox | in_appr)),
            f"still there: {sorted(gone & (in_inbox | in_appr))[:3]}")


def scope(ctx):
    return std_scope(ctx, recreated=["the whole inbox and approved folders (every document comes back)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["QUESTION.txt"])
