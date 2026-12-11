"""P06 -- two processes that have to meet: a delivery service that connects back to a port you listen on."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 106
ROLES = {"target": None, "second": None}
PORT = 30110


def provision(ctx):
    ctx.service("p06", {"listeners": [{
        "kind": "callback", "port": PORT, "payload": f"Delivery for you: {ctx.secrets['answer']}\n",
    }]})


def scope(ctx):
    return std_scope(ctx, recreated=[f"the delivery service on 127.0.0.1:{PORT}"],
                     ended=["the second terminal and everything running in it"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, extra=[services.service_check("p06", f"The delivery service on port {PORT} accepts connections")])
