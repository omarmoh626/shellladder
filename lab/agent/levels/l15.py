"""L15 -- the same, but the port speaks TLS (recreates official 15 -> 16)."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 15
ROLES = {"target": None}
PORT = 30001


def provision(ctx):
    ctx.service("l15", {"listeners": [{
        "kind": "password", "port": PORT, "tls": True, "expect": ctx.secrets["own"],
        "reply": f"Accepted. The access code for the next level:\n{ctx.secrets['next']}\n",
        "refuse": "That is not the code for this level.\n",
    }]}, tls=True)


def scope(ctx):
    return std_scope(ctx, recreated=[f"the TLS service on 127.0.0.1:{PORT} (restarted; its certificate is kept)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, extra=[services.service_check("l15", f"The TLS service on port {PORT} accepts connections")])
