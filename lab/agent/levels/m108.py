"""P08 -- a clone that is one commit behind its remote (bridge for the Git levels): fetch, then read the new commit."""
import os
import pwd
import subprocess

import gitkit
from ladderlib import common_checks, std_scope, check

NUMBER = 108
ROLES = {"target": None}


def provision(ctx):
    import shutil
    import tempfile
    import ladderlib as L
    pw = pwd.getpwnam(ctx.user)
    origin, proj = f"{ctx.home}/origin.git", f"{ctx.home}/proj"
    scratch = tempfile.mkdtemp(prefix="p08-", dir=L.STATE_DIR)
    try:
        wt = os.path.join(scratch, "wt")
        os.mkdir(wt)
        w = gitkit.Work(wt, scratch)
        w.commit("Start the release notes", {"README.md": "# release-tool\n\nNotes for the next release.\n",
                                             "release/draft.txt": "Draft only. Nothing is final.\n"})
        w.git("-c", "protocol.file.allow=always", "clone", "-q", "--bare", wt, origin)
        w.git("-c", "protocol.file.allow=always", "clone", "-q", origin, proj)         # the clone stops here
        w.commit("Publish the release notes", {"release/notes.txt": f"Release notes\nconfirmation code: {ctx.secrets['answer']}\n"})
        w.git("push", "-q", origin, "master")                                          # the remote moves on, the clone does not
    finally:
        shutil.rmtree(scratch, ignore_errors=True)
    for top in (origin, proj):
        for root, dirs, files in os.walk(top):
            for name in dirs + files:
                os.lchown(os.path.join(root, name), pw.pw_uid, pw.pw_gid)
        os.lchown(top, pw.pw_uid, pw.pw_gid)


def scope(ctx):
    return std_scope(ctx, recreated=["~/origin.git and ~/proj, rebuilt from scratch (your commits and fetches are gone)"])


def checks(ctx, manifest):
    ok = os.path.isdir(f"{ctx.home}/origin.git/objects") and os.path.isdir(f"{ctx.home}/proj/.git")
    return common_checks(ctx, manifest, extra=[check("repos", "The remote (origin.git) and the clone (proj) are present",
                                                      "infrastructure", "ok" if ok else "fail",
                                                      "" if ok else "Missing: use 'Reset this level'.")])
