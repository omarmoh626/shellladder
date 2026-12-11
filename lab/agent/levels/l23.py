"""L23 -- write a script, let cron run it as another user, then it deletes it (recreates official 23 -> 24)."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 23
ROLES = {"target": None}


def provision(ctx):
    nxt, me = ctx.next_user, ctx.user
    spool = f"/var/spool/{nxt}/foo"
    script = f"""#!/bin/bash
# Runs every file that {me} left in the drop folder, as {nxt}, then removes it.
who=$(whoami)
cd "/var/spool/$who/foo" || exit 1
for f in * .[!.]*; do
  [ -f "$f" ] || continue
  if [ "$(stat -c %U -- "$f")" = "{me}" ]; then
    timeout -s 9 60 "./$f"
  fi
  rm -f -- "$f"
done
"""
    cron = (f"SHELL=/bin/sh\nPATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin\n"
            f"* * * * * {nxt} /usr/local/bin/cronjob_{nxt}.sh >/dev/null 2>&1\n")
    ctx.clean_temp(nxt)
    # The drop folder: the learner can create files in it (others have write + execute) but cannot list it.
    ctx.sys_dir(spool, "root", nxt, 0o773, wipe=True)
    ctx.sys_write(f"/usr/local/bin/cronjob_{nxt}.sh", script, "root", "root", 0o755)
    ctx.sys_write(f"/etc/cron.d/ladder-{nxt}", cron, "root", "root", 0o644)


def scope(ctx):
    return std_scope(ctx, recreated=[f"the cron job of {ctx.next_user}, its script and its drop folder (system files outside your home)"],
                     ended=["scripts you left in the drop folder"])


def checks(ctx, manifest):
    cron = [c for c in services.infra_checks() if c["id"] == "cron"]
    return common_checks(ctx, manifest, extra=cron)
