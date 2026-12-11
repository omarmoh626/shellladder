"""V03 -- variation of the remote-access levels (13-16): a key login to read a password, then a TCP service that wants it."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 203
ROLES = {"target": None}
TARGET = "var03t"


def provision(ctx):
    r = ctx.rng("v03")
    port = 30120 + r.randrange(10)
    password = ctx.fake_code(r)
    private = ctx.make_ssh_key(TARGET)
    ctx.write_file(f"{ctx.home}/lab.key", private, ctx.user, ctx.user, 0o600)
    ctx.sys_write(f"/home/{TARGET}/service-pass.txt", password + "\n", TARGET, TARGET, 0o600)
    ctx.service("v03", {"listeners": [{
        "kind": "password", "port": port, "expect": password,
        "reply": f"Accepted. confirmation code: {ctx.secrets['answer']}\n",
        "refuse": "That is not the password for this service.\n",
    }]})
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   f"A service on this host listens on 127.0.0.1 port {port}. It wants one line: the password stored in the file\n"
                   f"service-pass.txt in the home directory of the account {TARGET}. You cannot read that home directly,\n"
                   f"but you hold the private key lab.key for that account and the SSH server accepts it.\n"
                   f"Fetch the password, give it to the service and read the confirmation code it answers with.\n", ctx.user, ctx.user, 0o640)


def scope(ctx):
    return std_scope(ctx, recreated=["a new SSH key pair, a new password and the service with its settings (possibly on another port)"])


def checks(ctx, manifest):
    sshd = [c for c in services.infra_checks() if c["id"] == "sshd"]
    return common_checks(ctx, manifest, readable=["lab.key", "QUESTION.txt"],
                         extra=[*sshd, services.service_check("v03", "The password service accepts connections")])
