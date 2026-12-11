"""L22 -- a cron script whose output file name depends on who runs it (recreates official 22 -> 23)."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 22
ROLES = {"target": None}


def provision(ctx):
    nxt = ctx.next_user
    script = f"""#!/bin/bash
# Publishes the access code of the user who runs this script, under a name derived from that user.
me=$(whoami)
name=$(echo "job output for $me" | md5sum | cut -d' ' -f1)
echo "Copying /etc/ladder_pass/$me to /tmp/$name"
cat "/etc/ladder_pass/$me" > "/tmp/$name"
chmod 644 "/tmp/$name"
"""
    cron = (f"SHELL=/bin/sh\nPATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin\n"
            f"* * * * * {nxt} /usr/local/bin/cronjob_{nxt}.sh >/dev/null 2>&1\n")
    ctx.clean_temp(nxt)
    ctx.sys_write(f"/usr/local/bin/cronjob_{nxt}.sh", script, "root", "root", 0o755)
    ctx.sys_write(f"/etc/cron.d/ladder-{nxt}", cron, "root", "root", 0o644)
    ctx.run_as(nxt, [f"/usr/local/bin/cronjob_{nxt}.sh"], cwd="/")


def scope(ctx):
    return std_scope(ctx, recreated=[f"the cron job of {ctx.next_user} and its script (system files outside your home)"])


def checks(ctx, manifest):
    cron = [c for c in services.infra_checks() if c["id"] == "cron"]
    return common_checks(ctx, manifest, extra=cron)
