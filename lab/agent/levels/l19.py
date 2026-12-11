"""L19 -- a setuid helper that runs a command as the next user (recreates official 19 -> 20)."""
from ladderlib import common_checks, std_scope

NUMBER = 19
ROLES = {"target": None}


def provision(ctx):
    # Setuid on a file in the home, which is on the image's overlay file system (not a tmpfs or a volume).
    ctx.sys_copy_binary("/opt/ladder/bin/do_as", f"{ctx.home}/rung20-do", owner=ctx.next_user, group=ctx.user, mode=0o4750)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["rung20-do"])
