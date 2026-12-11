"""L06 -- search the whole file system by owner, group and size (recreates official 6 -> 7).

Official goal (verified 2026-12-11): a file somewhere on the server, owned by the next user, group of this
level's user, 33 bytes. The location and the decoys below are original.
"""
from ladderlib import common_checks, std_scope

NUMBER = 6
ROLES = {"target": None}
LOCATIONS = ["/var/spool/archive-old", "/var/cache/archive-old", "/srv/archive-old", "/opt/archive-old",
             "/usr/local/share/archive-old", "/var/lib/archive-old"]


def provision(ctx):
    rng = ctx.rng("l06")
    locs = LOCATIONS[:]
    rng.shuffle(locs)
    me, nxt = ctx.user, ctx.next_user
    code = ctx.secrets["next"]
    ctx.sys_write(f"{locs[0]}/2019/q3/{nxt}.dat", code + "\n", owner=nxt, group=me, mode=0o640)      # the target: 33 bytes
    # decoys: each differs from the target in exactly one property
    ctx.sys_write(f"{locs[1]}/2019/q3/{nxt}.old", ctx.fake_code(rng, 31) + "\n", owner=nxt, group=me, mode=0o640)   # 32 bytes
    ctx.sys_write(f"{locs[2]}/2018/ledger.bak", ctx.fake_code(rng) + "\n", owner=nxt, group="root", mode=0o644)    # wrong group
    ctx.sys_write(f"{locs[3]}/shared/notes.txt", ctx.fake_code(rng) + "\n", owner="root", group=me, mode=0o640)    # wrong owner
    ctx.sys_write(f"{locs[4]}/misc/{me}.dat", ctx.fake_code(rng) + "\n", owner=me, group=me, mode=0o640)           # owner is this level's user
    ctx.sys_write(f"{locs[5]}/tmp/cache.bin", ctx.fake_code(rng, 39) + "\n", owner=nxt, group=me, mode=0o640)      # 40 bytes


def scope(ctx):
    s = std_scope(ctx)
    s["recreated"].append("the archive files this level scatters under /var, /srv, /opt and /usr/local")
    return s


def checks(ctx, manifest):
    return common_checks(ctx, manifest)
