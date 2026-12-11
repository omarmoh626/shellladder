"""L10 -- base64 text (recreates official 10 -> 11)."""
import base64

from ladderlib import common_checks, std_scope

NUMBER = 10
ROLES = {"target": None}


def provision(ctx):
    text = f"The access code for the next level is {ctx.secrets['next']}\n"
    ctx.write_file(f"{ctx.home}/data.txt", base64.encodebytes(text.encode()), owner=ctx.next_user, group=ctx.user, mode=0o640)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["data.txt"])
