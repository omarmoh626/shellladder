"""L13 -- log in to the next account with a private key, against the real sshd (recreates official 13 -> 14)."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 13
ROLES = {"target": None}


def provision(ctx):
    # A fresh key pair every time this level is provisioned. The matching public key is installed for the next
    # user in a root-owned file, so only this exact private key opens that account.
    private = ctx.make_ssh_key(ctx.next_user)
    ctx.write_file(f"{ctx.home}/sshkey.private", private, owner=ctx.next_user, group=ctx.user, mode=0o640)


def scope(ctx):
    return std_scope(ctx, recreated=["a new SSH key pair (the old private key stops working)"])


def checks(ctx, manifest):
    sshd = [c for c in services.infra_checks() if c["id"] == "sshd"]
    return common_checks(ctx, manifest, readable=["sshkey.private"], extra=sshd)
