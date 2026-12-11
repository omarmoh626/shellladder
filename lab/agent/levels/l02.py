"""L02 -- a file name with spaces and leading dashes (recreates official 2 -> 3)."""
from ladderlib import common_checks, std_scope

NUMBER = 2
ROLES = {"target": None}
NAME = "--spaces in this filename--"


def provision(ctx):
    ctx.write_file(f"{ctx.home}/{NAME}", ctx.secrets["next"] + "\n", owner=ctx.next_user, group=ctx.user, mode=0o640)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=[NAME])
