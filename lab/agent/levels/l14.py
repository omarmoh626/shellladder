"""L14 -- send this level's code to a TCP port on localhost (recreates official 14 -> 15)."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 14
ROLES = {"target": None}
PORT = 30000


def provision(ctx):
    ctx.service("l14", {"listeners": [{
        "kind": "password", "port": PORT, "expect": ctx.secrets["own"],
        "reply": f"Accepted. The access code for the next level:\n{ctx.secrets['next']}\n",
        "refuse": "That is not the code for this level.\n",
    }]})


def scope(ctx):
    return std_scope(ctx, recreated=[f"the service on 127.0.0.1:{PORT} (restarted with this level's settings)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, extra=[services.service_check("l14", f"The service on port {PORT} accepts connections")])
