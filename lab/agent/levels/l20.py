"""L20 -- a setuid client that connects to a port you choose (recreates official 20 -> 21). Two terminals."""
from ladderlib import common_checks, std_scope

NUMBER = 20
ROLES = {"target": None, "second": None}


def provision(ctx):
    ctx.sys_copy_binary("/opt/ladder/bin/suconnect", f"{ctx.home}/suconnect", owner=ctx.next_user, group=ctx.user, mode=0o4750)


def scope(ctx):
    return std_scope(ctx, ended=["the second terminal and everything running in it"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["suconnect"])
