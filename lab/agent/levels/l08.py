"""L08 -- find the only line that occurs once (recreates official 8 -> 9)."""
from ladderlib import common_checks, std_scope

NUMBER = 8
ROLES = {"target": None}
DISTINCT = 1000
REPEATS = 10


def provision(ctx):
    rng = ctx.rng("l08")
    rows = []
    for _ in range(DISTINCT):
        rows += [ctx.fake_code(rng)] * REPEATS
    rows.append(ctx.secrets["next"])
    rng.shuffle(rows)     # equal lines are NOT next to each other
    ctx.write_file(f"{ctx.home}/data.txt", "\n".join(rows) + "\n", owner=ctx.next_user, group=ctx.user, mode=0o640)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["data.txt"])
