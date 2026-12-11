"""P00 -- a disposable practice area with sample data. No code to find: this is a place to try commands."""
import json

import practicekit as K
from ladderlib import common_checks, std_scope

NUMBER = 100
ROLES = {"target": None}
DEMO_FILE = "/var/lib/ladder-practice/p00-demos.json"

# Known pipelines for the optional "stage by stage" view. The stage texts are fixed here, in the lab image: nothing a
# learner types ever reaches this table. They are really run (as prac00, in ~/sample, with a time limit) each time the
# practice area is set up, and the real output of every prefix of the pipeline is stored. The app reads it back through
# the existing `scope` operation. Explanations of each stage live in the app's content (app/src/content/demos.js).
DEMOS = {
    "top-clients": ["cut -d' ' -f1 access.log", "sort", "uniq -c", "sort -rn", "head -3"],
    "status-counts": ["cut -d'\"' -f3 access.log", "cut -d' ' -f2", "sort", "uniq -c"],
    "people-per-department": ["tail -n +2 people.csv", "cut -d, -f2", "sort", "uniq -c", "sort -rn"],
    "repeated-lines": ["sort notes.txt", "uniq -d"],
    "largest-numbers": ["sort -n numbers.txt", "tail -3"],
    "archive-peek": ["tar -tzf bundle.tar.gz", "wc -l"],
}
SHOW_LINES = 10


def provision(ctx):
    r = ctx.rng("p00")
    h = f"{ctx.home}/sample"
    ctx.make_dir(h, ctx.user, ctx.user, 0o750)
    ctx.write_file(f"{h}/README.txt", "Sample data for practice. Nothing here is secret and nothing here is real.\n"
                   "People, departments and addresses are invented. Break it, then use 'Reset this level'.\n\n"
                   "  access.log   a web server log, one request per line\n"
                   "  people.csv   made-up staff list: name,department,role,ext\n"
                   "  words.txt    one made-up word per line\n"
                   "  numbers.txt  one number per line\n"
                   "  notes.txt    a few lines of prose\n"
                   "  bundle.tar.gz  a compressed archive with two small files in it\n", ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{h}/access.log", K.access_log(r, 80), ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{h}/people.csv", K.people_csv(r, 24), ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{h}/words.txt", "\n".join(ctx.words(r, 40)) + "\n", ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{h}/numbers.txt", "".join(f"{r.randrange(1, 500)}\n" for _ in range(30)), ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{h}/notes.txt", "The ward round starts at nine.\nOrder more saline on Thursday.\nThe printer on level two jams "
                   "when the paper is damp.\nCall the help desk before you reboot anything.\nThe ward round starts at nine.\n",
                   ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{h}/bundle.tar.gz", K.gzip_bytes(K.tar_gz({
        "bundle/first.txt": "first file inside the archive\n", "bundle/second.txt": "second file inside the archive\n"})),
        ctx.user, ctx.user, 0o640)
    ctx.sys_dir("/var/lib/ladder-practice", "root", "root", 0o755)
    ctx.sys_write(DEMO_FILE, json.dumps(run_demos(ctx, h), indent=1) + "\n", "root", "root", 0o600)


def run_demos(ctx, directory):
    """Run every prefix of every known pipeline for real and keep the first lines of its output."""
    out = {}
    for name, stages in DEMOS.items():
        rows = []
        for k in range(1, len(stages) + 1):
            cmd = " | ".join(stages[:k])
            text = ctx.run_as(ctx.user, ["/bin/bash", "-c", cmd], cwd=directory, timeout=10)
            lines = text.splitlines()
            rows.append({"added": stages[k - 1], "command": cmd, "total": len(lines),
                         "lines": [ln[:200] for ln in lines[:SHOW_LINES]]})
        out[name] = rows
    return out


def scope(ctx):
    s = std_scope(ctx, recreated=["the sample files in ~/sample (restored to how they started)"])
    try:
        with open(DEMO_FILE) as f:
            s["demos"] = json.load(f)       # extra field for the page's "pipelines, stage by stage" view (no new operation)
    except (OSError, ValueError):
        s["demos"] = {}
    return s


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["sample/README.txt", "sample/access.log", "sample/people.csv"])
