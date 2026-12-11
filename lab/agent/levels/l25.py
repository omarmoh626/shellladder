"""L25 -- break out of a login shell that only shows a text (recreates official 25 -> 26).

The learner logs in to rung26 with a real private key against the real sshd. That account's passwd shell is
/usr/local/bin/showtext (set when the image is built), which runs `more` on a text file and ends. Nothing here opens an
unrestricted rung26 shell for the learner."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 25
ROLES = {"target": None}

TEXT = """\
+--------------------------------------------+
|                                            |
|   RUNG 26                                  |
|                                            |
|   This account shows this notice           |
|   and then ends the session.               |
|                                            |
+--------------------------------------------+
"""


def provision(ctx):
    private = ctx.make_ssh_key(ctx.next_user)
    ctx.write_file(f"{ctx.home}/rung26.sshkey", private, owner=ctx.user, group=ctx.user, mode=0o600)
    # The notice the next account's login shell displays. It lives in that account's home.
    ctx.sys_write(f"/home/{ctx.next_user}/text.txt", TEXT, ctx.next_user, ctx.next_user, 0o644)


def scope(ctx):
    return std_scope(ctx, recreated=["a new SSH key pair for rung26 (the old private key stops working)",
                                     "the notice file in the home of rung26"],
                     ended=["terminal sessions you opened on rung26 are not touched, but a new login uses the new key"])


def checks(ctx, manifest):
    sshd = [c for c in services.infra_checks() if c["id"] == "sshd"]
    return common_checks(ctx, manifest, readable=["rung26.sshkey"], extra=sshd)
