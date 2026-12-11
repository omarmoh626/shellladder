"""L26 -- the same restricted login shell, now as the account's own terminal, plus a setuid helper (official 26 -> 27).

This level's terminal is started through the account's real passwd shell (/usr/local/bin/showtext). If the window is tall
enough the text fits on the screen, `more` ends and so does the shell: that is the real behaviour, not a fault."""
from ladderlib import common_checks, std_scope

NUMBER = 26
ROLES = {"target": None}

TEXT = """\
+--------------------------------------------+
|                                            |
|   RUNG 26                                  |
|                                            |
|   This account shows this notice           |
|   and then ends the session.               |
|                                            |
+--------------------------------------------+
"""


def provision(ctx):
    ctx.write_file(f"{ctx.home}/text.txt", TEXT, owner=ctx.user, group=ctx.user, mode=0o644)
    ctx.sys_copy_binary("/opt/ladder/bin/do_as", f"{ctx.home}/rung27-do", owner=ctx.next_user, group=ctx.user, mode=0o4750)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["text.txt", "rung27-do"])
