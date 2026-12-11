"""V01 -- variation of the file-search levels (1-8): one file in a generated tree matches three properties at once."""
from ladderlib import common_checks, std_scope

NUMBER = 201
ROLES = {"target": None}
EXTS = [".log", ".txt", ".cfg", ".dat"]
DIRS = ["intake", "intake/2024", "intake/2025", "reports", "reports/weekly", "reports/old", "spool", "spool/tmp", "misc"]


def provision(ctx):
    r = ctx.rng("v01")
    ext = r.choice(EXTS)
    size = r.randrange(420, 2400)
    want_exec = r.choice([True, False])
    files = []          # (relative path, extension, size, executable)

    def add(e, s, x):
        while True:
            name = ctx.words(r, 1)[0] + r.choice(["", "-a", "-b", "_1", "_2"]) + e
            path = f"{r.choice(DIRS)}/{name}"
            if path not in {f[0] for f in files}:
                files.append((path, e, s, x))
                return

    add(ext, size, want_exec)                                              # the target
    for _ in range(2):
        add(ext, size, not want_exec)                                      # right name and size, wrong permission
    for d in (-7, -1, 1, 3, 11):
        add(ext, size + d, want_exec)                                      # almost the right size
    for e in r.sample([x for x in EXTS if x != ext], 3):
        add(e, size, want_exec)                                            # right size, wrong extension
    while len(files) < 44:                                                 # everything else, never a full match
        e, s, x = r.choice(EXTS), r.randrange(80, 3000), r.random() < 0.3
        if (e, s, x) != (ext, size, want_exec):
            add(e, s, x)
    # exactly one file may match all three properties
    assert sum(1 for f in files if f[1] == ext and f[2] == size and f[3] == want_exec) == 1
    top = ctx.home + "/depot"
    ctx.make_dir(top, ctx.user, ctx.user, 0o750)
    for d in DIRS:
        ctx.make_dir(f"{top}/{d}", ctx.user, ctx.user, 0o750)
    r.shuffle(files)
    for path, e, s, x in files:
        is_target = e == ext and s == size and x == want_exec
        head = f"confirmation code: {ctx.secrets['answer']}\n" if is_target else f"note {ctx.fake_code(r, 8)}\n"
        body = head
        while len(body) < s:
            body += " ".join(ctx.words(r, 7)) + "\n"
        body = body[:s - 1] + "\n"
        ctx.write_file(f"{top}/{path}", body, ctx.user, ctx.user, 0o750 if x else 0o640)
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   f"Somewhere under ~/depot there is exactly one file that\n"
                   f"  - has the extension {ext},\n"
                   f"  - is exactly {size} bytes long, and\n"
                   f"  - is {'executable' if want_exec else 'NOT executable'} (for its owner).\n"
                   f"Its first line holds the confirmation code.\n", ctx.user, ctx.user, 0o640)


def scope(ctx):
    return std_scope(ctx, recreated=["~/depot and QUESTION.txt (the same data again, until you ask for new data)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["QUESTION.txt"])
