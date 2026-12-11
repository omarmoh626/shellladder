"""L04 -- find the only human-readable file among ten (recreates official 4 -> 5)."""
from ladderlib import common_checks, std_scope

NUMBER = 4
ROLES = {"target": None}


def provision(ctx):
    rng = ctx.rng("l04")
    good = rng.randrange(10)
    ctx.make_dir(f"{ctx.home}/inhere", owner=ctx.user, group=ctx.user, mode=0o750)
    for i in range(10):
        path = f"{ctx.home}/inhere/-file{i:02d}"
        if i == good:
            data = (ctx.secrets["next"] + "\n").encode()
        else:
            n = rng.randrange(48, 200)
            b = bytearray(rng.randrange(256) for _ in range(n))
            taken = set()
            if i % 3 == 0:                  # ESC ( 0 switches the terminal to a line-drawing character set
                pos = rng.randrange(n - 4)
                b[pos:pos + 3] = b"\x1b(0"
                taken.update((pos, pos + 1, pos + 2))
            # Distinct positions, set last, so nothing overwrites them: one NUL (never plain text) and one byte above 0x7f.
            nul_at, high_at = rng.sample([k for k in range(n) if k not in taken], 2)
            b[nul_at] = 0x00
            b[high_at] = 0xff
            data = bytes(b)
        ctx.write_file(path, data, owner=ctx.next_user, group=ctx.user, mode=0o640)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["inhere/-file00"])
