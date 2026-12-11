"""V06 -- variation of the Git levels (27-31): a code sits in a file that was deleted from the project's history."""
import os
import pwd
import shutil
import tempfile

import gitkit
import ladderlib as L
from ladderlib import check, common_checks, std_scope

NUMBER = 206
ROLES = {"target": None}


def provision(ctx):
    r = ctx.rng("v06")
    pw = pwd.getpwnam(ctx.user)
    dest = f"{ctx.home}/records"
    names = []
    while len(names) < 4:
        w = ctx.words(r, 1)[0]
        if w not in names:
            names.append(w)
    keep, gone, fake_name, extra = names
    scratch = tempfile.mkdtemp(prefix="v06-", dir=L.STATE_DIR)
    try:
        wt = os.path.join(scratch, "wt")
        os.mkdir(wt)
        w = gitkit.Work(wt, scratch)
        w.commit("Start the records folder", {"README.md": "# records\n\nPlain notes, one file per topic.\n"})
        w.commit(f"Add notes on {keep}", {f"notes/{keep}.txt": " ".join(ctx.words(r, 8)) + "\n"})
        w.commit(f"Add a draft: {gone}", {f"drafts/{gone}.txt": f"confirmation code: {ctx.secrets['answer']}\n"})
        w.commit(f"Add notes on {extra}", {f"notes/{extra}.txt": " ".join(ctx.words(r, 8)) + "\n"})
        w.commit(f"Add the old export: {fake_name}", {f"export/{fake_name}.txt": f"confirmation code: {ctx.fake_code(r)}\n"})
        w.commit("Remove the draft", remove=[f"drafts/{gone}.txt"])
        w.commit(f"Fix a typo in {keep}", {f"notes/{keep}.txt": " ".join(ctx.words(r, 9)) + "\n"})
        w.git("-c", "protocol.file.allow=always", "clone", "-q", wt, dest)
        w.git("-C", dest, "remote", "remove", "origin")      # the scratch folder it came from is deleted below
    finally:
        shutil.rmtree(scratch, ignore_errors=True)
    for root, dirs, files in os.walk(dest):
        for name in dirs + files:
            os.lchown(os.path.join(root, name), pw.pw_uid, pw.pw_gid)
    os.lchown(dest, pw.pw_uid, pw.pw_gid)
    ctx.write_file(f"{ctx.home}/QUESTION.txt",
                   "~/records is a Git repository. A text file with a confirmation code in it used to be in the project\n"
                   "but was deleted at some point. Find that file in the history and read the code from it.\n"
                   "(A file that is still in the project is not the one you want.)\n", ctx.user, ctx.user, 0o640)


def scope(ctx):
    return std_scope(ctx, recreated=["~/records, rebuilt from scratch (your own commits are gone)"])


def checks(ctx, manifest):
    ok = os.path.isdir(f"{ctx.home}/records/.git")
    return common_checks(ctx, manifest, readable=["QUESTION.txt"],
                         extra=[check("repo", "The repository ~/records is present", "infrastructure", "ok" if ok else "fail",
                                      "" if ok else "Missing: use 'Reset this level'.")])
