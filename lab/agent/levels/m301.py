"""E01 -- streams and command flow. Pull one department's valid records out of a feed, keep the complaints apart in their own
file, leave the input untouched, and explain each stage. The checker also runs the learner's script on a log it has not seen."""
import hashlib
import re

import missionkit as K
from ladderlib import common_checks, std_scope

NUMBER = 301
TITLE = "E01 streams and command flow"
FINAL_PHASE = ""
ROLES = {"target": None}

DEPTS = ["PHARMACY", "NURSING", "HELPDESK", "RECORDS"]
ITEMS = ["gauze-roll", "saline-500ml", "nitrile-gloves", "syringe-5ml", "sharps-bin", "toner-black", "usb-cable", "face-masks",
         "label-sheet", "pen-blue", "paper-a4", "hand-soap", "pharmacy-pack", "pharmacy-labels"]
PEOPLE = ["ph_amira", "ph_boris", "nu_dalia", "nu_emeka", "hd_farah", "hd_goran", "rec_hana", "fac_ivo"]
VALID = re.compile(r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d (PHARMACY|NURSING|HELPDESK|RECORDS) req=R\d{4} item=[a-z0-9-]+ qty=\d+ by=[a-z_]+$")

# The reader the learner is given. It prints valid records on standard output and one complaint per bad line on standard error.
READER = '''#!/usr/bin/env python3
"""feed-reader FILE -- print the valid records of a clinic request feed on stdout; complain about bad lines on stderr.
Exit status 0 when every line was fine, 3 when at least one line was bad (the good lines are still printed)."""
import re
import sys

DEPTS = ("PHARMACY", "NURSING", "HELPDESK", "RECORDS")
bad = 0
if len(sys.argv) != 2:
    print("usage: feed-reader FILE", file=sys.stderr)
    sys.exit(2)
try:
    f = open(sys.argv[1], encoding="utf-8")
except OSError as e:
    print(f"feed-reader: cannot open {sys.argv[1]}: {e.strerror}", file=sys.stderr)
    sys.exit(2)
with f:
    for n, raw in enumerate(f, 1):
        line = raw.rstrip("\\n")
        parts = line.split(" ")
        reason = None
        if len(parts) != 6:
            reason = "wrong number of fields"
        elif not re.fullmatch(r"\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d", parts[0]):
            reason = "bad time stamp"
        elif parts[1] not in DEPTS:
            reason = "unknown department"
        elif not re.fullmatch(r"req=R\\d{4}", parts[2]):
            reason = "bad request id"
        elif not re.fullmatch(r"item=[a-z0-9-]+", parts[3]):
            reason = "bad item"
        elif not re.fullmatch(r"qty=\\d+", parts[4]):
            reason = "bad quantity"
        elif not re.fullmatch(r"by=[a-z_]+", parts[5]):
            reason = "bad requester"
        if reason:
            bad += 1
            print(f"feed-reader: line {n}: {reason}", file=sys.stderr)
        else:
            print(line)
sys.exit(3 if bad else 0)
'''


def make_feed(r, lines, bad_count):
    """A feed of request lines, in time order, with `bad_count` damaged lines mixed in."""
    out = []
    minute = r.randrange(0, 20)
    for i in range(lines):
        minute += r.randrange(1, 5)
        t = f"2025-03-04T{8 + minute // 60:02d}:{minute % 60:02d}:{r.randrange(60):02d}"
        out.append(f"{t} {r.choice(DEPTS)} req=R{1000 + i * 7 + r.randrange(7)} item={r.choice(ITEMS)} qty={r.randrange(1, 60)} by={r.choice(PEOPLE)}")
    for k in r.sample(range(lines), 4):                         # look-alikes: the word "pharmacy" in an item name of another department
        parts = out[k].split(" ")
        parts[1] = r.choice(["NURSING", "HELPDESK", "RECORDS"])
        parts[3] = "item=" + r.choice(["pharmacy-pack", "pharmacy-labels"])
        out[k] = " ".join(parts)
    picked = r.sample(range(lines), bad_count)
    for j, k in enumerate(picked):
        parts = out[k].split(" ")
        if j < 2:                                              # two damaged lines still say PHARMACY, so filtering the raw feed is not enough
            parts[1] = "PHARMACY"
            kind = r.choice([1, 3, 4])
        else:
            kind = r.randrange(5)
        if kind == 0:
            out[k] = " ".join(parts[:4])                       # fields missing
            continue
        elif kind == 1:
            parts[4] = "qty=" + r.choice(["many", "", "x9"])    # bad quantity
        elif kind == 2:
            parts[1] = r.choice(["PHARM", "STORES", "pharmacy"])  # unknown department (the last is a lower-case decoy)
        elif kind == 3:
            out[k] = "#" + " ".join(parts)                     # damaged time stamp
            continue
        else:
            parts[2] = "req=" + r.choice(["R12", "12", "R12x4"])
        out[k] = " ".join(parts)
    return "\n".join(out) + "\n"


def expected(feed):
    """Independent of the reader: the valid PHARMACY lines, sorted."""
    ok = [ln for ln in feed.splitlines() if VALID.match(ln)]
    return sorted(ln for ln in ok if ln.split(" ")[1] == "PHARMACY")


def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("e01")
    feed = make_feed(r, 64, 7)
    ctx.make_dir(f"{ctx.home}/bin", ctx.user, ctx.user, 0o750)
    ctx.write_file(f"{ctx.home}/bin/feed-reader", READER, "root", ctx.user, 0o755)
    ctx.write_file(f"{ctx.home}/visits.log", feed, ctx.user, ctx.user, 0o640)
    ctx.make_dir(f"{ctx.home}/out", ctx.user, ctx.user, 0o750)
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   "The file ~/visits.log is a feed of supply requests. Some lines are damaged.\n"
                   "The program ~/bin/feed-reader prints the valid lines on standard output and complains about each damaged\n"
                   "line on standard error.\n\n"
                   "Make a small script, ~/out/pipeline.sh, that is run as:   bash ~/out/pipeline.sh INPUT OUTDIR\n"
                   "and writes two files into OUTDIR:\n"
                   "  pharmacy.txt   the VALID requests of the PHARMACY department only, sorted (plain `sort`)\n"
                   "  errors.txt     the complaints of feed-reader, exactly as it printed them, and nothing else\n"
                   "Run it on ~/visits.log with OUTDIR=~/out, so the two files exist there. Do not change visits.log.\n"
                   "Also write ~/out/stages.txt: one line for each stage of your pipeline, saying in your own words what that\n"
                   "stage does and why it is in that place.\n\n"
                   "When you think it is done, run:   mission-check\n", ctx.user, ctx.user, 0o640)
    K.write_truth(ctx, {"input_sha": hashlib.sha256(feed.encode()).hexdigest(), "seed": ctx.secrets["own"][:8]})


def verify(v, phase):
    home = v.home
    feed_path = f"{home}/visits.log"
    v.check("visits.log is exactly as it was handed out (the input is preserved)", v.sha(feed_path) == v.data["input_sha"],
            "A file you redirected output into, or edited, no longer matches the original.")
    feed = v.read(feed_path) or ""
    # the files made on the real input
    pharm = v.read(f"{home}/out/pharmacy.txt")
    errs = v.read(f"{home}/out/errors.txt")
    want = expected(feed)
    got = None if pharm is None else [x for x in pharm.splitlines()]
    v.check("out/pharmacy.txt holds the valid PHARMACY requests, sorted, from visits.log", got == want,
            "missing" if got is None else f"{len(got)} lines, expected {len(want)}" + (f"; first difference: {next((f'{a!r} vs {b!r}' for a, b in zip(got, want) if a != b), 'length only')}" if got != want else ""))
    rc, _, real_err = v.run_as(v.user, [f"{home}/bin/feed-reader", feed_path])
    v.check("out/errors.txt holds exactly feed-reader's complaints (standard error), and nothing from standard output",
            errs is not None and errs == real_err, "missing" if errs is None else "it differs from what feed-reader prints on standard error")
    # the script itself, on a feed it has not seen
    script = f"{home}/out/pipeline.sh"
    src = v.read(script)
    v.check("out/pipeline.sh exists and uses feed-reader", src is not None and "feed-reader" in src, "write the script first")
    if src is not None and "feed-reader" in src:
        import random
        r = random.Random(int(hashlib.sha256((v.data["seed"] + "unseen").encode()).hexdigest(), 16))
        unseen = make_feed(r, 50, 5)
        d = v.scratch()
        v.put(f"{d}/unseen.log", unseen)
        v.run_as(v.user, ["/bin/mkdir", f"{d}/out"])
        rc, out, err = v.run_as(v.user, ["/bin/bash", script, f"{d}/unseen.log", f"{d}/out"], timeout=20)
        p2 = v.read(f"{d}/out/pharmacy.txt")
        e2 = v.read(f"{d}/out/errors.txt")
        _, _, real2 = v.run_as(v.user, [f"{home}/bin/feed-reader", f"{d}/unseen.log"])
        v.check("the script also gives the right pharmacy.txt on a feed it has never seen", p2 is not None and p2.splitlines() == expected(unseen),
                "A lower-case 'pharmacy' inside an item name, or a damaged line that still contains PHARMACY, must not be picked up.")
        v.check("and the right errors.txt on that feed", e2 is not None and e2 == real2, "")
    stages = v.read(f"{home}/out/stages.txt") or ""
    lines = [x for x in stages.splitlines() if len(x.strip()) >= 12]
    n_stage = (src or "").count("|") + 1
    v.check(f"out/stages.txt has a line of explanation for each stage ({n_stage} needed)", len(lines) >= max(3, n_stage),
            "This check only counts that you wrote an explanation per stage; it cannot judge your reasoning. Compare it with the debrief afterwards.")


def scope(ctx):
    return std_scope(ctx, recreated=["visits.log, bin/feed-reader, your out/ folder and the mission's private check data"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["visits.log", "QUESTION.txt"])
