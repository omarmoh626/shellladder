"""P01 -- read a manual to find the right options of `sort` (bridge for the early levels)."""
import practicekit as K
from ladderlib import common_checks, std_scope

NUMBER = 101
ROLES = {"target": None}


def provision(ctx):
    r = ctx.rng("p01")
    answer = ctx.secrets["answer"]
    items = r.sample(K.ITEMS, 28)
    qtys = r.sample(range(3, 900), len(items))      # all different, so the largest is unambiguous
    top = qtys.index(max(qtys))
    rows = ["id,item,qty,code"]
    for i, (it, q) in enumerate(zip(items, qtys)):
        code = answer if i == top else ctx.fake_code(r)
        rows.append(f"{100 + i},{it},{q},{code}")
    # The file is not sorted by quantity, and the largest row is not at an edge.
    ctx.write_file(f"{ctx.home}/inventory.csv", "\n".join(rows) + "\n", ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{ctx.home}/QUESTION.txt", "inventory.csv lists stock. Columns: id,item,qty,code.\n"
                   "Find the row with the largest qty and read its code (the last column).\n", ctx.user, ctx.user, 0o640)


def scope(ctx):
    return std_scope(ctx, recreated=["inventory.csv and QUESTION.txt"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["inventory.csv", "QUESTION.txt"])
