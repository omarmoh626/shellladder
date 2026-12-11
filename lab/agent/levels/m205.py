"""V05 -- variation of the cron levels (21-23): a job run by another account publishes a code under a derived name."""
import services
from ladderlib import common_checks, std_scope

NUMBER = 205
ROLES = {"target": None}
OWNER = "var05t"


def provision(ctx):
    r = ctx.rng("v05")
    phrase = "report for " + " ".join(ctx.words(r, 2))
    script = f"""#!/bin/bash
# Publishes this account's code under a name that is computed from a phrase.
name=$(echo "{phrase}" | md5sum | cut -d' ' -f1)
cat /home/{OWNER}/code.txt > "/tmp/$name"
chmod 644 "/tmp/$name"
"""
    cron = (f"SHELL=/bin/sh\nPATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin\n"
            f"* * * * * {OWNER} /usr/local/bin/cronjob_{OWNER}.sh >/dev/null 2>&1\n")
    ctx.clean_temp(OWNER)
    ctx.sys_write(f"/home/{OWNER}/code.txt", f"confirmation code: {ctx.secrets['answer']}\n", OWNER, OWNER, 0o600)
    ctx.sys_write(f"/usr/local/bin/cronjob_{OWNER}.sh", script, "root", "root", 0o755)
    ctx.sys_write(f"/etc/cron.d/ladder-{OWNER}", cron, "root", "root", 0o644)
    ctx.run_as(OWNER, [f"/usr/local/bin/cronjob_{OWNER}.sh"], cwd="/")
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   f"A scheduled job runs every minute as the account {OWNER}. It copies a confirmation code out of that\n"
                   f"account's home into a file in /tmp. Find out how the job works and read the code from where it puts it.\n"
                   f"(Start with /etc/cron.d.)\n", ctx.user, ctx.user, 0o640)


def scope(ctx):
    return std_scope(ctx, recreated=[f"the cron job of {OWNER}, its script and its code file (system files outside your home)"])


def checks(ctx, manifest):
    cron = [c for c in services.infra_checks() if c["id"] == "cron"]
    return common_checks(ctx, manifest, readable=["QUESTION.txt"], extra=cron)
