"""E04 -- ACL diagnosis. A named-user ACL entry, the effective mask, or a parent directory without traversal rights keeps one person
from doing their job, or lets the wrong person in. The learner repairs the smallest thing and proves the others stay denied."""
import subprocess

import missionkit as K
from ladderlib import common_checks, std_scope

NUMBER = 304
TITLE = "E04 ACL diagnosis"
FINAL_PHASE = ""
ROLES = {"target": None}
TOP = "/srv/clinic/e04"
DIR = f"{TOP}/dispensing"
FILE = f"{DIR}/log.csv"
WARM = "/srv/clinic/e04w"


def acl(*args):
    subprocess.run(["/usr/bin/setfacl", *args], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def provision(ctx):
    K.begin(ctx)
    r = ctx.rng("e04")
    variant = r.choice(["mask", "traversal", "wrong-person"])
    broken_dir = r.choice([TOP, DIR])
    ctx.sys_dir("/srv/clinic", "root", "root", 0o755)
    ctx.sys_dir(TOP, ctx.user, ctx.user, 0o750, wipe=True)
    ctx.sys_dir(DIR, ctx.user, ctx.user, 0o750)
    ctx.sys_write(FILE, "date,drug,qty,by\n2025-03-04,amoxicillin,20,ph_boris\n2025-03-04,saline,6,ph_amira\n", ctx.user, ctx.user, 0o660)
    ctx.sys_dir(WARM, ctx.user, ctx.user, 0o750, wipe=True)
    ctx.sys_write(f"{WARM}/scratch.txt", "practice file: change its ACL as often as you like\n", ctx.user, ctx.user, 0o640)
    for d in (TOP, DIR, WARM):              # an earlier attempt may have left entries on a folder that survives the wipe
        acl("-b", d)
    for d in (TOP, DIR):
        for who in ("ph_amira", "ph_boris"):
            if variant == "traversal" and d == broken_dir and who == "ph_amira":
                continue
            acl("-m", f"u:{who}:x", d)
        if variant == "wrong-person":
            acl("-m", "u:nu_dalia:x", d)
    if variant == "mask":
        acl("-m", "u:ph_amira:rw,u:ph_boris:r,m::r", FILE)
    elif variant == "traversal":
        acl("-m", "u:ph_amira:rw,u:ph_boris:r", FILE)
    else:
        acl("-m", "u:nu_dalia:rw,u:ph_boris:r", FILE)
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   "Work to do on the shared dispensing log:  /srv/clinic/e04/dispensing/log.csv\n\n"
                   "  ph_amira (pharmacist)  must be able to read AND add lines to it.\n"
                   "  ph_boris (technician)  must be able to read it, but never change it.\n"
                   "  nu_dalia (nurse) and hd_goran (help desk) must have no access at all.\n\n"
                   "Right now at least one of those is not true. Find out which, and why, and repair the smallest thing that is wrong.\n"
                   "Do not make anything world-readable or world-writable (chmod 777 or o+rw is not a repair).\n"
                   "You own the folder, so you may change its ACLs. To see what a person is allowed to do, act as them:\n"
                   "    sudo -u ph_amira cat /srv/clinic/e04/dispensing/log.csv\n"
                   "    sudo -u ph_amira touch /srv/clinic/e04/dispensing/log.csv      (touch needs write permission)\n"
                   "(Your account may run only id, ls, cat, test, touch and tee as the fictional staff.)\n\n"
                   "Warm-up (not checked): the folder /srv/clinic/e04w has a scratch file. Give ph_amira read access to it, watch it\n"
                   "fail until the directory is traversable, then take everything back with setfacl -b.\n"
                   "When done, run:   mission-check\n", ctx.user, ctx.user, 0o640)
    K.write_truth(ctx, {"variant": variant})


def entries(v, path):
    rc, out, _ = v.run_as(v.user, ["/usr/bin/getfacl", "-cp", path])
    return out.splitlines() if rc == 0 else []


def named(v, path):
    return {l.split(":")[1] for l in entries(v, path) if l.startswith("user:") and l.split(":")[1]}


def verify(v, phase):
    can = v.can
    v.check("ph_amira can read the log", can("ph_amira", FILE, "r"), "Check the path she must walk (every directory needs x for her) and the effective permissions of her entry.")
    v.check("ph_amira can write to the log", can("ph_amira", FILE, "w"), "Compare her entry with the line `#effective:` and with the mask.")
    v.check("ph_boris can read the log", can("ph_boris", FILE, "r"))
    v.check("ph_boris cannot change the log", not can("ph_boris", FILE, "w"))
    v.check("nu_dalia has no access to the log", not can("nu_dalia", FILE, "r") and not can("nu_dalia", FILE, "w"),
            "Someone who should not be there still has an entry that works.")
    v.check("hd_goran has no access to the log", not can("hd_goran", FILE, "r") and not can("hd_goran", FILE, "w"))
    modes = [v.run_as(v.user, ["/usr/bin/stat", "-c", "%a", p])[1].strip() for p in (TOP, DIR, FILE)]
    v.check("nothing was opened to everyone (the 'other' permission digit is 0 on the folders and the file)", all(m and m[-1] == "0" for m in modes), f"modes now: {modes}")
    extra = named(v, FILE) - {"ph_amira", "ph_boris"}
    v.check("the file's ACL names nobody but ph_amira and ph_boris", not extra, f"also named: {sorted(extra)}")


def scope(ctx):
    return std_scope(ctx, recreated=["/srv/clinic/e04 and /srv/clinic/e04w (system folders for this mission: owner, mode and ACLs go back to the start)"])


def checks(ctx, manifest):
    return common_checks(ctx, manifest, readable=["QUESTION.txt"])
