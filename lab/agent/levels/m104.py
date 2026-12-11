"""P04 -- a compressed archive inside a scratch directory (bridge for the unpacking levels)."""
import practicekit as K
from ladderlib import common_checks, std_scope

NUMBER = 104
ROLES = {"target": None}


def provision(ctx):
    r = ctx.rng("p04")
    files = {"bundle/README.txt": "A shipment note. The parts are in the parts folder.\n"}
    holder = r.randrange(1, 9)
    for k in range(1, 9):
        text = " ".join(ctx.words(r, 6)) + "\n"
        if k == holder:
            text += f"confirmation code: {ctx.secrets['answer']}\n"
        files[f"bundle/parts/part-{k:02d}.txt"] = text
    ctx.write_file(f"{ctx.home}/bundle.dat", K.gzip_bytes(K.tar_gz(files)), ctx.user, ctx.user, 0o640)


def scope(ctx):
    return std_scope(ctx, recreated=["bundle.dat"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["bundle.dat"])
