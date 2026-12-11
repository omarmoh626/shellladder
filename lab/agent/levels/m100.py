"""P00 -- a disposable practice area with sample data. No code to find: this is a place to try commands."""
import practicekit as K
from ladderlib import common_checks, std_scope

NUMBER = 100
ROLES = {"target": None}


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


def scope(ctx):
    return std_scope(ctx, recreated=["the sample files in ~/sample (restored to how they started)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["sample/README.txt", "sample/access.log", "sample/people.csv"])
