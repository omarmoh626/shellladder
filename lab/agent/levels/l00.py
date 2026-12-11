"""L00 — read the introductory file (recreates the official 0 -> 1 objective).

Official objective (verified 2026-12-11): the credential for the next level is in a file
named `readme` in the home directory. Everything here (wording, owner/mode, code) is original.
"""
from ladderlib import LevelCtx, check, manifest_checks, probe_access, user_name

NUMBER = 0
ROLES = {"target": None}

README = """\
ShellLadder, level 0 -> 1

You opened this file, so the first task is done.

The access code for level 1 is on the next line.

{code}

Copy it exactly and submit it in the page. Do not add spaces around it.
"""


def provision(ctx: LevelCtx):
    # Owned by the next user, readable by this level's group: the same shape real systems use.
    ctx.write_file(f"{ctx.home}/readme", README.format(code=ctx.secrets["next"]),
                   owner=user_name(1), group=ctx.user, mode=0o640)


def scope(ctx: LevelCtx):
    return {
        "recreated": [f"{ctx.home} (everything inside, including files you created)"],
        "ended": [f"all processes owned by {ctx.user}, including open terminals for this level"],
        "kept": [f"/work/{ctx.user} (your persistent scratch directory)",
                 "your progress, hints used and completion records",
                 "other levels"],
    }


def checks(ctx: LevelCtx, manifest):
    out = []
    readable = probe_access(ctx.user, f"{ctx.home}/readme")
    out.append(check("readme_readable", "readme can be read by this level's user", "infrastructure",
                     "ok" if readable == "ok" else ("changed" if readable in ("ENOENT", "EACCES") else "unknown"),
                     "" if readable == "ok" else f"open() as {ctx.user} failed: {readable}"))
    out += manifest_checks(ctx, manifest)
    # Expected restrictions: these denials are part of the design, not faults.
    nxt = user_name(ctx.level + 1)
    r = probe_access(ctx.user, f"/etc/ladder_pass/{nxt}")
    if r == "EACCES":
        st, detail = "ok", "Denied, as designed."
    elif r == "ENOENT":
        st, detail = "ok", "Not created yet: that level is not unlocked, so there is nothing to read."
    else:
        st, detail = "fail", f"Unexpected result ({r}). A future credential may be exposed: this is a lab fault."
    out.append(check("deny_next_password", f"Expected denial: {ctx.user} cannot read the next level's password file",
                     "restriction", st, detail))
    r = probe_access(ctx.user, f"/home/{nxt}", want_dir=True)
    out.append(check("deny_next_home", f"Expected denial: {ctx.user} cannot enter {nxt}'s home",
                     "restriction", "ok" if r == "EACCES" else "fail",
                     "Denied, as designed." if r == "EACCES" else f"Unexpected result ({r})."))
    return out
