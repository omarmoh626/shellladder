"""L24 -- brute-force a four-digit pin on one open connection (recreates official 24 -> 25)."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 24
ROLES = {"target": None}
PORT = 30002


def provision(ctx):
    rng = ctx.rng("l24")
    pin = f"{rng.randrange(10000):04d}"
    ctx.service("l24", {"listeners": [{
        "kind": "pin", "port": PORT, "expect": ctx.secrets["own"], "pin": pin,
        "banner": "Pin checker. Send the access code of this level and a four-digit pin on one line, separated by a space.\n",
        "refuse": "Not accepted. Try another pin.\n",
        "reply": f"Accepted. The access code for the next level:\n{ctx.secrets['next']}\n",
    }]})


def scope(ctx):
    return std_scope(ctx, recreated=[f"the pin service on 127.0.0.1:{PORT} (restarted with a new pin)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, extra=[services.service_check("l24", f"The pin service on port {PORT} accepts connections")])
