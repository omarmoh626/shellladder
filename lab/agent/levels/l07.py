"""L07 -- find a value next to a word in a large file (recreates official 7 -> 8)."""
from ladderlib import common_checks, std_scope

NUMBER = 7
ROLES = {"target": None}
LINES = 6000


def provision(ctx):
    rng = ctx.rng("l07")
    pool = ctx.words(rng, 400)
    pool = [w for w in pool if "million" not in w]
    rows = [f"{rng.choice(pool)}\t{ctx.fake_code(rng)}" for _ in range(LINES)]
    for decoy in ("million", "billionth", "thousandth", "millions"):
        rows[rng.randrange(LINES)] = f"{decoy}\t{ctx.fake_code(rng)}"
    rows[rng.randrange(LINES)] = f"millionth\t{ctx.secrets['next']}"
    ctx.write_file(f"{ctx.home}/data.txt", "\n".join(rows) + "\n", owner=ctx.next_user, group=ctx.user, mode=0o640)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["data.txt"])
