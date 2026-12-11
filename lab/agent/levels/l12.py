"""L12 -- a hexdump of a repeatedly compressed file (recreates official 12 -> 13)."""
import bz2
import gzip
import io
import subprocess
import tarfile

from ladderlib import common_checks, std_scope

NUMBER = 12
ROLES = {"target": None}
LAYERS = 7


def _wrap(kind, data, name):
    if kind == "gzip":
        buf = io.BytesIO()
        with gzip.GzipFile(filename=name, mode="wb", fileobj=buf, mtime=0) as g:
            g.write(data)
        return buf.getvalue()
    if kind == "bzip2":
        return bz2.compress(data)
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w", format=tarfile.USTAR_FORMAT) as t:
        info = tarfile.TarInfo(name)
        info.size = len(data)
        info.mtime = 0
        info.mode = 0o644
        t.addfile(info, io.BytesIO(data))
    return buf.getvalue()


def provision(ctx):
    rng = ctx.rng("l12")
    kinds = ["gzip", "bzip2", "tar"] + [rng.choice(["gzip", "bzip2", "tar"]) for _ in range(LAYERS - 3)]
    rng.shuffle(kinds)
    data = f"The access code for the next level is {ctx.secrets['next']}\n".encode()
    for i, kind in enumerate(kinds):          # innermost layer first
        data = _wrap(kind, data, f"data{LAYERS - i}.bin")
    dump = subprocess.run(["xxd"], input=data, capture_output=True, check=True).stdout
    ctx.write_file(f"{ctx.home}/data.txt", dump, owner=ctx.next_user, group=ctx.user, mode=0o640)


def scope(ctx):
    return std_scope(ctx)


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["data.txt"])
