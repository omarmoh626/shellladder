"""V02 -- variation of the encoding and archive levels (9-12): a base64 text hides three compression or archive layers."""
import base64
import bz2
import gzip
import io
import lzma
import tarfile

from ladderlib import common_checks, std_scope

NUMBER = 202
ROLES = {"target": None}


def _wrap(kind, data, name):
    if kind == "gzip":
        buf = io.BytesIO()
        with gzip.GzipFile(filename=name, mode="wb", fileobj=buf, mtime=0) as g:
            g.write(data)
        return buf.getvalue()
    if kind == "bzip2":
        return bz2.compress(data)
    if kind == "xz":
        return lzma.compress(data, format=lzma.FORMAT_XZ)
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w", format=tarfile.USTAR_FORMAT) as t:
        info = tarfile.TarInfo(name)
        info.size, info.mtime, info.mode = len(data), 0, 0o644
        t.addfile(info, io.BytesIO(data))
    return buf.getvalue()


def layers_for(instance):
    """Three layers with at least two kinds. The order comes from a fixed shuffle of every possible stack, indexed by the
    instance, so two data sets in a row never have the same layers (the code inside differs in every case anyway)."""
    import itertools
    import random
    stacks = [s for s in itertools.product(["gzip", "bzip2", "xz", "tar"], repeat=3) if len(set(s)) >= 2]
    random.Random("ladder-v02-layers").shuffle(stacks)
    number = int("".join(ch for ch in str(instance) if ch.isdigit()) or 0)    # the instance is a string such as "s2001"
    return list(stacks[number % len(stacks)])


def provision(ctx):
    r = ctx.rng("v02")
    kinds = layers_for(ctx.instance)
    data = f"confirmation code: {ctx.secrets['answer']}\n".encode()
    for i, kind in enumerate(kinds):                        # innermost layer first
        data = _wrap(kind, data, ctx.words(r, 1)[0] + ".bin")
    ctx.write_file(f"{ctx.home}/parcel.txt", base64.encodebytes(data), ctx.user, ctx.user, 0o640)
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   "parcel.txt is text. It holds a message that was wrapped several times.\n"
                   "Take the wrapping off layer by layer (check what each result is before you choose the next tool).\n"
                   "The innermost layer is a text line with the confirmation code.\n", ctx.user, ctx.user, 0o640)


def scope(ctx):
    return std_scope(ctx, recreated=["parcel.txt and QUESTION.txt"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["parcel.txt", "QUESTION.txt"])
