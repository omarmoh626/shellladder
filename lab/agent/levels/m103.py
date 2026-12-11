"""P03 -- file names the shell treats specially: a `$`, spaces and a leading dash (bridge for quoting and globs)."""
from ladderlib import common_checks, std_scope

NUMBER = 103
ROLES = {"target": None}


def provision(ctx):
    d = f"{ctx.home}/files"
    ctx.make_dir(d, ctx.user, ctx.user, 0o750)
    ctx.write_file(f"{d}/$report.txt", f"confirmation code: {ctx.secrets['answer']}\n", ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{d}/report.txt", "This is the other report. It has no code in it.\n", ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{d}/my notes.txt", "A name with a space in it is two words to the shell until it is quoted.\n"
                   "This file holds no code either.\n", ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{d}/-draft.txt", "A draft. Nothing in it.\n", ctx.user, ctx.user, 0o640)


def scope(ctx):
    return std_scope(ctx, recreated=["the four files in ~/files"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["files/$report.txt", "files/report.txt"])
