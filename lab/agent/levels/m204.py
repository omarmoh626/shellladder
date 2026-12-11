"""V04 -- variation of the setuid levels (19-20): a helper runs commands as another account that owns the code."""
from ladderlib import common_checks, std_scope

NUMBER = 204
ROLES = {"target": None}
OWNER = "var04t"


def provision(ctx):
    r = ctx.rng("v04")
    words = []
    while len(words) < 5:
        w = ctx.words(r, 1)[0]
        if w not in words:
            words.append(w)
    target = r.choice(words)
    d = f"/home/{OWNER}/files"
    ctx.sys_dir(d, OWNER, OWNER, 0o750, wipe=True)
    for w in words:
        code = ctx.secrets["answer"] if w == target else ctx.fake_code(r)
        ctx.sys_write(f"{d}/{ctx.words(r, 1)[0]}-{ctx.fake_code(r, 4).lower()}.txt", f"label: {w}\nconfirmation code: {code}\n", OWNER, OWNER, 0o600)
    # setuid on the image file system, like the helper of level 19
    ctx.sys_copy_binary("/opt/ladder/bin/do_as", f"{ctx.home}/var04-do", owner=OWNER, group=ctx.user, mode=0o4750)
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   f"The account {OWNER} keeps five small files in its home, in the folder files. You cannot open that home yourself.\n"
                   f"The program ./var04-do runs any command with the rights of {OWNER}.\n"
                   f"Find the file whose first line is\n  label: {target}\nand read the confirmation code in it.\n", ctx.user, ctx.user, 0o640)


def scope(ctx):
    return std_scope(ctx, recreated=[f"the five files in /home/{OWNER}/files and the helper ~/var04-do"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["var04-do", "QUESTION.txt"])
