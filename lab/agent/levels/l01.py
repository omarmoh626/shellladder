"""L01 -- read a file whose name is a single dash (recreates official 1 -> 2).

Official objective (verified 2026-12-11): the code for the next level is in a file called `-` in the home
directory. Wording, owner and mode here are original.
"""
from ladderlib import common_checks, std_scope

NUMBER = 1
ROLES = {"target": None}


def provision(ctx):
    ctx.write_file(f"{ctx.home}/-", ctx.secrets["next"] + "\n", owner=ctx.next_user, group=ctx.user, mode=0o640)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["-"])
