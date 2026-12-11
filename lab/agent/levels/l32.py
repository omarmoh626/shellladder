"""L32 -- a login shell that changes every line to capital letters (recreates official 32 -> 33).

rung32's passwd shell is /usr/local/bin/uppershell, a setuid program owned by rung33 (set at image build time for the
path, installed here for the file). The terminal of this level is started through that real shell."""
from ladderlib import common_checks, std_scope

NUMBER = 32
ROLES = {"target": None}


def provision(ctx):
    ctx.sys_copy_binary("/opt/ladder/bin/uppershell", "/usr/local/bin/uppershell", owner=ctx.next_user, group=ctx.user, mode=0o4750)


def scope(ctx):
    return std_scope(ctx, recreated=["/usr/local/bin/uppershell (the login shell of this level, setuid rung33)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest)
