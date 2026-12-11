"""L33 -- the honest ending of the official chain (recreates the official page that follows level 33).

The official page says that level 34 does not exist. There is no puzzle here. The terminal is a normal login and the
home holds a note with the local completion code. The original capstone that follows is NOT an official level."""
from ladderlib import common_checks, std_scope

NUMBER = 33
ROLES = {"target": None}


def provision(ctx):
    text = (
        "You have reached the end of the official chain.\n"
        "\n"
        "The official page that follows level 33 says that level 34 does not exist (yet). ShellLadder keeps that\n"
        "ending as it is: there is no official level behind this file.\n"
        "\n"
        "The code below is a local completion marker, made for your copy of ShellLadder on this computer. It opens\n"
        "nothing on any real server. Submit it on the page to record that you finished the official chain.\n"
        "\n"
        f"Local completion code: {ctx.secrets['next']}\n"
        "\n"
        "ShellLadder's own capstone mission is a different thing: it is original, it is labelled that way, and it\n"
        "is not part of the official game.\n"
    )
    ctx.write_file(f"{ctx.home}/ENDING.txt", text, owner=ctx.user, group=ctx.user, mode=0o644)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["ENDING.txt"])
