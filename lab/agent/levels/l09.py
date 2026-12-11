"""L09 -- readable strings inside a binary file (recreates official 9 -> 10)."""
import subprocess

from ladderlib import common_checks, std_scope

NUMBER = 9
ROLES = {"target": None}
SIZE = 18000


def _build(ctx, rng):
    # Noise without the byte '=' (0x3d), so every '=' in `strings` output comes from a line this level planted.
    noise = bytearray(rng.choice([b for b in range(256) if b != 0x3D]) for _ in range(SIZE))
    w = ctx.words(rng, 12)
    items = [
        "=" * rng.randrange(8, 14) + " " + ctx.secrets["next"],      # the target
        "=" * rng.randrange(4, 9) + " " + w[0],                      # decoys that also start with a run of '='
        "=" * rng.randrange(3, 7) + " " + w[1],
        f"mode={w[2]}", f"{w[3]}={rng.randrange(1000)}",             # single '=' only
        f"{w[4]} {w[5]} {w[6]}", f"{w[7]}-{w[8]}-{w[9]}", f"{w[10]} {w[11]}", "end of block", "checksum follows",
    ]
    rng.shuffle(items)
    slot = SIZE // len(items)
    for i, item in enumerate(items):
        raw = b"\x00" + item.encode() + b"\x00"
        at = i * slot + rng.randrange(0, slot - len(raw))
        noise[at:at + len(raw)] = raw
    return bytes(noise)


def provision(ctx):
    rng = ctx.rng("l09")
    # Random bytes sometimes start like a known format and `file` then names it (for example "OpenPGP Public Key").
    # The level says "data", so draw again until `file` itself reports plain data. Deterministic for a given instance.
    for _ in range(200):
        blob = _build(ctx, rng)
        kind = subprocess.run(["file", "-b", "-"], input=blob, capture_output=True, check=True).stdout.decode().strip()
        if kind == "data":
            break
    else:
        raise RuntimeError(f"could not build a data file that `file` calls plain data (last: {kind})")
    ctx.write_file(f"{ctx.home}/data.txt", blob, owner=ctx.next_user, group=ctx.user, mode=0o640)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["data.txt"])
