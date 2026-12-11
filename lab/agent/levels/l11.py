"""L11 -- ROT13 (recreates official 11 -> 12)."""
import codecs

from ladderlib import common_checks, std_scope

NUMBER = 11
ROLES = {"target": None}


def provision(ctx):
    text = f"The access code for the next level is {ctx.secrets['next']}\n"
    ctx.write_file(f"{ctx.home}/data.txt", codecs.encode(text, "rot_13"), owner=ctx.next_user, group=ctx.user, mode=0o640)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["data.txt"])
