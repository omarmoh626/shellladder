"""E06 -- reliable shell scripting. Repair a small backup script (quoting, argument and input checks, exit status, safe repeated
runs). The checker runs the learner's script on awkward inputs it prepared itself, including a deliberate failure."""
import missionkit as K
from ladderlib import common_checks, std_scope

NUMBER = 306
TITLE = "E06 reliable shell scripting"
FINAL_PHASE = ""
ROLES = {"target": None}

BUGGY = '''#!/bin/bash
# backup-notes.sh SRC DEST -- copy every note in SRC to DEST as NAME.bak and write a summary.
src=$1
dest=$2
mkdir -p $dest
for f in $(ls $src); do
  cp $src/$f $dest/$f.bak
  echo "copied: $f" >> $dest/summary.txt
done
echo "all done"
'''


def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("e06")
    ctx.make_dir(f"{ctx.home}/bin", ctx.user, ctx.user, 0o750)
    ctx.write_file(f"{ctx.home}/bin/backup-notes.sh", BUGGY, ctx.user, ctx.user, 0o750)
    ctx.make_dir(f"{ctx.home}/notes", ctx.user, ctx.user, 0o750)
    for name in ("ward round.txt", "stock order March.txt", "plain.txt"):
        ctx.write_file(f"{ctx.home}/notes/{name}", " ".join(ctx.words(r, 8)) + "\n", ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   "~/bin/backup-notes.sh is meant to be run as   backup-notes.sh SRC DEST   (try it on ~/notes and a folder of your choice).\n"
                   "It has several faults. Repair it so that, for any SRC and DEST:\n\n"
                   "  1. Every regular file directly inside SRC (hidden files too) is copied to DEST/NAME.bak with identical content,\n"
                   "     whatever its name: spaces, a leading dash, wildcard characters.\n"
                   "  2. DEST/summary.txt is rewritten on every run (never appended to). It has one line `copied: NAME` or\n"
                   "     `failed: NAME` per file, then a last line `done: N copied, M failed`. Order of the file lines does not matter.\n"
                   "  3. Running it twice in a row leaves DEST exactly as after the first run.\n"
                   "  4. If SRC is not a directory: print an explanation on standard error, exit with status 1, and do not create DEST.\n"
                   "  5. If the number of arguments is not two: print a usage line on standard error and exit with status 2.\n"
                   "  6. If a file cannot be copied (for example it is unreadable), carry on with the others, list it as `failed:`,\n"
                   "     and finish with exit status 1. Exit status is 0 only when every file was copied.\n\n"
                   "The checker will run your script on inputs you have not seen, including one deliberately unreadable file.\n"
                   "When done, run:   mission-check\n", ctx.user, ctx.user, 0o640)
    K.write_truth(ctx, {})


def verify(v, phase):
    script = f"{v.home}/bin/backup-notes.sh"
    if v.read(script) is None:
        v.check("~/bin/backup-notes.sh exists", False, "use 'Reset this level' to get the original back")
        return
    d = v.scratch()
    src = f"{d}/src"
    names = ["meeting notes.txt", "-dash.txt", "star*.txt", ".hidden", "plain.txt", "a b  c.txt"]
    v.run_as(v.user, ["/bin/mkdir", src])
    for n in names:
        v.put(f"{d}/tmp.txt", f"content of {n}\n")
        v.run_as(v.user, ["/bin/cp", "--", f"{d}/tmp.txt", f"{src}/{n}"])
    sh = lambda *args, **kw: v.run_as(v.user, ["/bin/bash", script, *args], cwd=d, timeout=20, **kw)

    dest = f"{d}/dest1"
    rc, out, err = sh(src, dest)
    copied = {}
    for n in names:
        copied[n] = v.read(f"{dest}/{n}.bak")
    ok_copy = all(copied[n] == f"content of {n}\n" for n in names)
    v.check("every file is copied, with identical content, whatever its name (spaces, leading dash, wildcard, hidden)", ok_copy,
            "not copied correctly: " + ", ".join(n for n in names if copied[n] != f"content of {n}\n")[:150])
    summary = (v.read(f"{dest}/summary.txt") or "").splitlines()
    want = {f"copied: {n}" for n in names} | {f"done: {len(names)} copied, 0 failed"}
    v.check("summary.txt lists every file as copied and ends with the totals", set(summary) == want and len(summary) == len(want),
            f"{len(summary)} lines, expected {len(want)}")
    v.check("a fully successful run exits with status 0", rc == 0, f"exit status was {rc}")
    before = v.run_as(v.user, ["/usr/bin/bash", "-c", f"cd '{dest}' && sha256sum -- * .* 2>/dev/null | sort"])[1]
    rc2, _, _ = sh(src, dest)
    after = v.run_as(v.user, ["/usr/bin/bash", "-c", f"cd '{dest}' && sha256sum -- * .* 2>/dev/null | sort"])[1]
    v.check("running it twice leaves the destination exactly as after the first run (summary is not appended to)", before and before == after and rc2 == 0,
            "the destination changed on the second run")

    rc, out, err = sh(f"{d}/does-not-exist", f"{d}/dest2")
    v.check("a missing source: message on standard error, exit status 1, destination not created",
            rc == 1 and err.strip() != "" and v.run_as(v.user, ["/usr/bin/test", "-e", f"{d}/dest2"])[0] != 0,
            f"exit {rc}, stderr {'empty' if not err.strip() else 'present'}, dest {'exists' if v.run_as(v.user, ['/usr/bin/test', '-e', d + '/dest2'])[0] == 0 else 'absent'}")
    rc, out, err = sh(src)
    v.check("the wrong number of arguments: usage on standard error and exit status 2", rc == 2 and err.strip() != "", f"exit {rc}")
    rc, out, err = sh(src, f"{d}/d", "extra")
    v.check("too many arguments are refused the same way", rc == 2, f"exit {rc}")

    # a deliberate failure: one unreadable file
    v.put(f"{d}/tmp.txt", "secret\n")
    v.run_as(v.user, ["/bin/cp", "--", f"{d}/tmp.txt", f"{src}/locked.txt"])
    v.run_as(v.user, ["/bin/chmod", "000", f"{src}/locked.txt"])
    dest3 = f"{d}/dest3"
    rc, out, err = sh(src, dest3)
    s3 = set((v.read(f"{dest3}/summary.txt") or "").splitlines())
    want3 = {f"copied: {n}" for n in names} | {"failed: locked.txt", f"done: {len(names)} copied, 1 failed"}
    others = all(v.read(f"{dest3}/{n}.bak") == f"content of {n}\n" for n in names)
    v.check("an unreadable file is reported as failed while the others are still copied", s3 == want3 and others, f"summary had {len(s3)} distinct lines, expected {len(want3)}")
    v.check("and the run exits with status 1", rc == 1, f"exit status was {rc}")


def scope(ctx):
    return std_scope(ctx, recreated=["bin/backup-notes.sh (back to the faulty original: your edits are gone) and the notes folder"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["QUESTION.txt"])
