"""L03 -- a hidden file in the `inhere` directory (recreates official 3 -> 4)."""
from ladderlib import common_checks, std_scope

NUMBER = 3
ROLES = {"target": None}


def provision(ctx):
    ctx.make_dir(f"{ctx.home}/inhere", owner=ctx.user, group=ctx.user, mode=0o750)
    ctx.write_file(f"{ctx.home}/inhere/.unlisted", ctx.secrets["next"] + "\n", owner=ctx.next_user, group=ctx.user, mode=0o640)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["inhere/.unlisted"])
