"""L18 -- a login that logs you out again (recreates official 18 -> 19).

The terminal starts on the neutral `bench` account. The target account `rung18` has a real .bashrc that ends every
interactive session, and a real sshd. Nothing opens an unrestricted rung18 shell for the learner."""
from ladderlib import common_checks, std_scope

NUMBER = 18
ROLES = {"target": "bench"}

TRAP = """
# ShellLadder level 18: this account ends every interactive session.
echo 'Byebye! This account does not keep interactive sessions.'
exit 0
"""


def provision(ctx):
    ctx.write_file(f"{ctx.home}/readme", ctx.secrets["next"] + "\n", owner=ctx.next_user, group=ctx.user, mode=0o640)
    with open("/etc/skel/.bashrc") as f:
        bashrc = f.read().rstrip("\n") + "\n" + TRAP
    ctx.write_file(f"{ctx.home}/.bashrc", bashrc, owner=ctx.user, group=ctx.user, mode=0o644)
    ctx.reset_role_home("bench")      # no old known_hosts or history from an earlier attempt


def scope(ctx):
    return std_scope(ctx, recreated=["the workbench account's home (bench), including its SSH known_hosts and history"],
                     ended=["all processes owned by bench"])


def checks(ctx, manifest):
    import services
    sshd = [c for c in services.infra_checks() if c["id"] == "sshd"]
    return common_checks(ctx, manifest, extra=sshd)
