"""P02 -- two output streams and an exit status. `noisy` is a small setuid program: it prints 300 report lines on
standard output and one notice (holding the code) on standard error, then exits with status 3. The notice is read
from a file only the service account can read, so the program has to be run to see it."""
from ladderlib import common_checks, std_scope

NUMBER = 102
ROLES = {"target": None}
MSG = "/var/lib/ladder-practice/p02.msg"


def provision(ctx):
    ctx.sys_dir("/var/lib/ladder-practice", "root", "root", 0o755)
    ctx.sys_write(MSG, ctx.secrets["answer"] + "\n", "ladsvc", "ladsvc", 0o400)
    # setuid ladsvc on the image file system (like the helper of level 20): it runs with the service account's rights.
    ctx.sys_copy_binary("/opt/ladder/bin/noisy", f"{ctx.home}/noisy", owner="ladsvc", group=ctx.user, mode=0o4750)


def scope(ctx):
    return std_scope(ctx, recreated=["the program ~/noisy and the file it reads its notice from"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["noisy"])
