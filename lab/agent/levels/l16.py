"""L16 -- find the right port among many, then use the key it returns (recreates official 16 -> 17)."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 16
ROLES = {"target": None}
LOW, HIGH = 31000, 32000


def provision(ctx):
    rng = ctx.rng("l16")
    ports = rng.sample(range(LOW, HIGH + 1), 5)
    kinds = ["echo", "echo", "echo", "echo-tls", "key-tls"]
    rng.shuffle(kinds)
    private = ctx.make_ssh_key(ctx.next_user)       # the key the right port hands out, for the next account
    listeners = []
    for port, kind in zip(ports, kinds):
        spec = {"port": port, "tls": kind.endswith("-tls")}
        if kind.startswith("key"):
            spec.update({"kind": "key", "expect": ctx.secrets["own"],
                         "reply": "Accepted. Credentials for the next account follow.\n" + private,
                         "refuse": "That is not the code for this level.\n"})
        else:
            spec["kind"] = "echo"
        listeners.append(spec)
    ctx.service("l16", {"listeners": listeners}, tls=True)


def scope(ctx):
    return std_scope(ctx, recreated=[f"the five services in the range {LOW}-{HIGH} (new ports and a new key pair)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, extra=[services.service_check("l16", "The five services accept connections")])
