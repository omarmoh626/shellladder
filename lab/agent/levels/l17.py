"""L17 -- find the one changed line between two files (recreates official 17 -> 18)."""
from ladderlib import common_checks, std_scope

NUMBER = 17
ROLES = {"target": None}
LINES = 100


def provision(ctx):
    rng = ctx.rng("l17")
    old = [ctx.fake_code(rng) for _ in range(LINES)]
    new = list(old)
    new[rng.randrange(LINES)] = ctx.secrets["next"]
    for name, rows in (("passwords.old", old), ("passwords.new", new)):
        ctx.write_file(f"{ctx.home}/{name}", "\n".join(rows) + "\n", owner=ctx.next_user, group=ctx.user, mode=0o640)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["passwords.old", "passwords.new"])
