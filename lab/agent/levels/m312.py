"""E12 -- file integrity. A hash baseline, the files as they are now, and a list of change records. Find what changed, was added or
was removed, and separate what a change record covers from what still needs a human look. Nothing is repaired: the point is to read.
A hash difference says a file differs; it does not say why."""
import hashlib
import os
import re

import missionkit as K
from ladderlib import common_checks, std_scope

NUMBER = 312
TITLE = "E12 file integrity"
FINAL_PHASE = ""
ROLES = {"target": None}

POOL = ["conf/app.conf", "conf/db.conf", "conf/limits.conf", "conf/queue.conf", "bin/start.sh", "bin/backup.sh", "bin/report tool.sh",
        "docs/README.txt", "docs/old notes.txt", "data/seed.csv", "data/archive/2024.csv", "data/archive/2023.csv",
        "lib/helpers.py", "lib/format tools.py"]
NEW_POOL = ["data/new-clients.csv", "conf/extra.conf", "bin/.helper.sh", "docs/meeting notes.txt", "lib/patch one.py", "data/archive/2025.csv"]
ACTORS = ["ph_amira", "ph_boris", "nu_dalia", "hd_goran", "rec_hana", "fac_ivo"]
DAYS = ["2025-03-01", "2025-03-02", "2025-03-03", "2025-03-04"]


def body(ctx, r, path):
    first = {"conf": "# settings for the clinic service\n", "bin": "#!/bin/sh\n", "docs": "", "data": "id,value\n", "lib": '"""helpers"""\n'}[path.split("/")[0]]
    return first + "\n".join(" ".join(ctx.words(r, 5)) for _ in range(r.randrange(4, 9))) + "\n"


def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("e12")
    base = r.sample(POOL, 12)
    fate = {}
    order = base[:]
    r.shuffle(order)
    kinds = ["mod_auth", "mod_auth", "mod_unrev", "mod_unrev", "touched", "rem_auth", "rem_unrev", "rec_nochange", "rec_mismatch"]
    for p, k in zip(order, kinds):
        fate[p] = k
    base_content = {p: body(ctx, r, p) for p in base}
    root = f"{ctx.home}/site"
    ctx.make_dir(root, ctx.user, ctx.user, 0o750)
    current = {}
    expected = []                     # [category, status, path]
    records = []                      # (day, id, action, path, who)
    n = 100
    for p in base:
        k = fate.get(p)
        text = base_content[p]
        if k in ("mod_auth", "mod_unrev"):
            text = text + "# edited: " + " ".join(ctx.words(r, 3)) + "\n"
        if k in ("rem_auth", "rem_unrev", "rec_mismatch"):
            pass                       # not present now
        else:
            current[p] = text
        n += 1
        if k == "mod_auth":
            records.append((r.choice(DAYS), f"CR-{n}", "modify", p, r.choice(ACTORS))); expected.append(["changed", "authorized", p])
        elif k == "mod_unrev":
            expected.append(["changed", "needs-review", p])
        elif k == "rem_auth":
            records.append((r.choice(DAYS), f"CR-{n}", "remove", p, r.choice(ACTORS))); expected.append(["removed", "authorized", p])
        elif k == "rem_unrev":
            expected.append(["removed", "needs-review", p])
        elif k == "rec_nochange":
            records.append((r.choice(DAYS), f"CR-{n}", "modify", p, r.choice(ACTORS)))      # a record for a file that did not change: not a finding
        elif k == "rec_mismatch":
            records.append((r.choice(DAYS), f"CR-{n}", "modify", p, r.choice(ACTORS))); expected.append(["removed", "needs-review", p])
    adds = r.sample(NEW_POOL, 3)
    for i, p in enumerate(adds):
        current[p] = body(ctx, r, p)
        n += 1
        if i == 0:
            records.append((r.choice(DAYS), f"CR-{n}", "add", p, r.choice(ACTORS))); expected.append(["added", "authorized", p])
        else:
            expected.append(["added", "needs-review", p])
    r.shuffle(records)
    for p, text in current.items():
        d = os.path.dirname(p)
        if d:
            parts = d.split("/")
            for i in range(1, len(parts) + 1):
                ctx.make_dir(f"{root}/{'/'.join(parts[:i])}", ctx.user, ctx.user, 0o750)
        mode = 0o750 if p.startswith("bin/") else 0o640
        ctx.write_file(f"{root}/{p}", text, ctx.user, ctx.user, mode)
    touched = [p for p, k in fate.items() if k == "touched"][0]
    os.utime(f"{root}/{touched}", (1_700_000_000, 1_700_000_000), follow_symlinks=False)
    baseline = "".join(f"{hashlib.sha256(base_content[p].encode()).hexdigest()}  {p}\n" for p in sorted(base))
    ctx.write_file(f"{ctx.home}/baseline.sha256", baseline, ctx.user, ctx.user, 0o640)
    changes = "# change records: date|id|action|path|approved by\n" + "".join(f"{d}|{i}|{a}|{p}|approved-by={w}\n" for d, i, a, p, w in records)
    ctx.write_file(f"{ctx.home}/changes.txt", changes, ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   "~/site is a folder of files. ~/baseline.sha256 lists the SHA-256 hash of every file as it was when the folder was last\n"
                   "signed off (the format `sha256sum` writes and `sha256sum -c` reads). ~/changes.txt lists the change records:\n"
                   "date|id|action|path|approved-by, where action is add, modify or remove.\n\n"
                   "Compare the folder with the baseline and write ~/report.txt, one line for every difference, as\n"
                   "    CATEGORY STATUS PATH\n"
                   "  CATEGORY: changed (content differs), added (not in the baseline) or removed (in the baseline, gone now)\n"
                   "  STATUS:   authorized if a change record has the same action for the same path, otherwise needs-review\n"
                   "  PATH:     as the baseline writes it (relative to ~/site; the rest of the line, so spaces are fine)\n"
                   "A file whose modification time moved but whose content is the same is not a difference. A change record whose file did\n"
                   "not change is not a difference either. A record for a different action than what happened does not authorize it.\n\n"
                   "Add one line starting with   caveat:   saying in your own words what this report can and cannot tell a reviewer.\n"
                   "Do not repair anything and do not edit the baseline, the records or ~/site: the report is the work product.\n"
                   "When done, run:   mission-check\n", ctx.user, ctx.user, 0o640)
    K.write_truth(ctx, {"expected": expected, "current": {p: hashlib.sha256(t.encode()).hexdigest() for p, t in current.items()},
                        "baseline_sha": hashlib.sha256(baseline.encode()).hexdigest(), "changes_sha": hashlib.sha256(changes.encode()).hexdigest()})


LINE = re.compile(r"^(changed|added|removed) (authorized|needs-review) (.+)$")


def verify(v, phase):
    home, site = v.home, f"{v.home}/site"
    # the evidence must be as it was found
    rc, out, _ = v.run_as(v.user, ["/usr/bin/find", site, "-type", "f", "-printf", "%P\\0"])
    now = {x for x in out.split("\0") if x} if rc == 0 else None
    want = v.data["current"]
    shas_ok = now is not None and now == set(want) and all(v.sha(f"{site}/{p}") == s for p, s in want.items())
    v.check("~/site is exactly as it was found (nothing repaired, nothing deleted, nothing added)", shas_ok, "A file in ~/site was changed, added or removed after you were given it. Use 'Reset this level' for a fresh copy.")
    v.check("baseline.sha256 and changes.txt are untouched", v.sha(f"{home}/baseline.sha256") == v.data["baseline_sha"] and v.sha(f"{home}/changes.txt") == v.data["changes_sha"])
    text = v.read(f"{home}/report.txt")
    v.check("~/report.txt exists", text is not None, "write ~/report.txt first")
    if text is None:
        return
    got, bad, caveat = [], [], ""
    for i, line in enumerate(text.splitlines(), 1):
        if not line.strip() or line.startswith("#"):
            continue
        if line.startswith("caveat:"):
            caveat = line[7:].strip()
            continue
        m = LINE.match(line)
        if m:
            got.append([m.group(1), m.group(2), m.group(3)])
        else:
            bad.append(f"line {i}: {line[:60]}")
    v.check("every line of the report is CATEGORY STATUS PATH or a caveat", not bad, "; ".join(bad[:3]))
    exp = v.data["expected"]
    gp = {(c, p) for c, _, p in got}
    ep = {(c, p) for c, _, p in exp}
    dup = len(got) != len(set(map(tuple, got)))
    wrong = sorted(gp - ep)
    missing = len(ep - gp)
    for cat in ("changed", "added", "removed"):
        e, g = {p for c, p in ep if c == cat}, {p for c, p in gp if c == cat}
        v.check(f"the '{cat}' lines name exactly the files that {cat.replace('changed', 'differ in content').replace('added', 'are new').replace('removed', 'are gone')}", e == g and not dup,
                f"you listed {len(g)} and there are {len(e)}; of yours, not a real difference: {sorted(g - e)[:3]}; real ones you missed: {len(e - g)}")
    smap = {(c, p): s for c, s, p in exp}
    wrong_status = [f"{c} {s} {p}" for c, s, p in got if (c, p) in smap and smap[(c, p)] != s]
    v.check("every STATUS is right (authorized only where a change record has the same action for the same path)", not wrong_status and not wrong and not missing,
            f"{len(wrong_status)} line(s) with the wrong status" + (f", for example: {wrong_status[0]}" if wrong_status else ""))
    v.check("the report has a caveat line of some substance (counted, not graded)", len(caveat) >= 40,
            "This check only counts characters; it cannot judge what you wrote. A hash difference says a file differs, not who changed it or why.")


def scope(ctx):
    return std_scope(ctx, recreated=["~/site, baseline.sha256 and changes.txt (a new random set of differences is NOT made: the same data returns)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["QUESTION.txt", "baseline.sha256", "changes.txt"])
