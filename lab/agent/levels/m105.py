"""P05 -- an SSH private key whose permissions are too open, used against the real sshd (bridge for levels 13 and 16)."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 105
ROLES = {"target": None}
TARGET = "prac05t"


def provision(ctx):
    private = ctx.make_ssh_key(TARGET)          # the public half goes to a root-owned file that only sshd reads
    ctx.make_dir(f"{ctx.home}/keys", ctx.user, ctx.user, 0o750)
    # Deliberately 0644: the SSH client refuses a key that other users can read. Fixing that is the exercise.
    ctx.write_file(f"{ctx.home}/keys/lab.key", private, ctx.user, ctx.user, 0o644)
    ctx.sys_write(f"/home/{TARGET}/vault.txt", f"confirmation code: {ctx.secrets['answer']}\n", TARGET, TARGET, 0o600)


def scope(ctx):
    return std_scope(ctx, recreated=["a new SSH key pair (the old private key stops working)", f"vault.txt in /home/{TARGET}"])


def checks(ctx, manifest):
    sshd = [c for c in services.infra_checks() if c["id"] == "sshd"]
    return common_checks(ctx, manifest, readable=["keys/lab.key"], extra=sshd)
