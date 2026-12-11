"""L05 -- find a file by size, readability and permissions (recreates official 5 -> 6).

Official goal (verified 2026-12-11): a file somewhere under `inhere` that is human-readable, 1033 bytes in size
and not executable. Directory layout, names and decoys are original.
"""
from ladderlib import common_checks, std_scope

NUMBER = 5
ROLES = {"target": None}
SIZE = 1033
NAMES = ["-file1", "-file2", "-file3", "spaces file1", ".hidden"]


def _text(ctx, rng, size, first=None):
    lines = [first] if first else []
    total = sum(len(x) + 1 for x in lines)
    while True:
        line = " ".join(ctx.words(rng, rng.randrange(5, 10)))
        if total + len(line) + 1 > size - 1:
            break
        lines.append(line)
        total += len(line) + 1
    body = "\n".join(lines)
    body += " " * (size - 1 - len(body)) + "\n"   # pad with spaces so the size is exact
    data = body.encode()
    assert len(data) == size
    return data


def _binary(rng, size):
    b = bytearray(rng.randrange(256) for _ in range(size))
    b[0], b[1] = 0x00, 0xff
    return bytes(b)


def provision(ctx):
    rng = ctx.rng("l05")
    ctx.make_dir(f"{ctx.home}/inhere", owner=ctx.user, group=ctx.user, mode=0o750)
    dirs = [f"maybe{n:02d}" for n in range(20)]
    slots = [(d, n) for d in dirs for n in NAMES]
    rng.shuffle(slots)
    role = {}
    role[slots[0]] = "target"
    for s in slots[1:5]:
        role[s] = "text-exec"          # right size, readable, but executable
    for s in slots[5:8]:
        role[s] = "binary-size"        # right size, not executable, but not readable text
    for s in slots[8:10]:
        role[s] = "binary-exec"
    for s, delta in zip(slots[10:16], (-1, 1, -5, 5, 1, -1)):
        role[s] = f"near:{SIZE + delta}"   # almost the right size
    for d in dirs:
        ctx.make_dir(f"{ctx.home}/inhere/{d}", owner=ctx.user, group=ctx.user, mode=0o750)
    for (d, n) in slots:
        kind = role.get((d, n), "other")
        mode = 0o640
        if kind == "target":
            data, mode = _text(ctx, rng, SIZE, first=ctx.secrets["next"]), 0o640
        elif kind == "text-exec":
            data, mode = _text(ctx, rng, SIZE, first=ctx.fake_code(rng)), 0o750
        elif kind == "binary-size":
            data = _binary(rng, SIZE)
        elif kind == "binary-exec":
            data, mode = _binary(rng, SIZE), 0o750
        elif kind.startswith("near:"):
            data = _text(ctx, rng, int(kind[5:]), first=ctx.fake_code(rng))
        else:
            size = rng.choice([s for s in range(120, 1900) if s != SIZE and abs(s - SIZE) > 5])
            data = _text(ctx, rng, size, first=ctx.fake_code(rng)) if rng.random() < 0.8 else _binary(rng, size)
        ctx.write_file(f"{ctx.home}/inhere/{d}/{n}", data, owner=ctx.next_user, group=ctx.user, mode=mode)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["inhere"])
