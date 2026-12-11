"""L21 -- read what a cron job does and where it leaves its output (recreates official 21 -> 22)."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 21
ROLES = {"target": None}


def provision(ctx):
    nxt = ctx.next_user
    rng = ctx.rng("l21")
    out = "/tmp/" + "".join(rng.choice("0123456789abcdefghijklmnopqrstuvwxyz") for _ in range(24))
    script = f"#!/bin/bash\n# Publishes the access code of {nxt} for a monitoring tool.\ncat /etc/ladder_pass/{nxt} > {out}\nchmod 644 {out}\n"
    cron = (f"SHELL=/bin/sh\nPATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin\n"
            f"* * * * * {nxt} /usr/local/bin/cronjob_{nxt}.sh >/dev/null 2>&1\n")
    ctx.clean_temp(nxt)
    ctx.sys_write(f"/usr/local/bin/cronjob_{nxt}.sh", script, "root", "root", 0o755)
    ctx.sys_write(f"/etc/cron.d/ladder-{nxt}", cron, "root", "root", 0o644)
    ctx.run_as(nxt, [f"/usr/local/bin/cronjob_{nxt}.sh"], cwd="/")      # run once now so the output exists at once


def scope(ctx):
    return std_scope(ctx, recreated=[f"the cron job of {ctx.next_user} and its script (system files outside your home)"])


def checks(ctx, manifest):
    cron = [c for c in services.infra_checks() if c["id"] == "cron"]
    return common_checks(ctx, manifest, extra=cron)
