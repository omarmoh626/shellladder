"""Helpers for the Git levels (27-31): a real bare repository, served by the real sshd through the account's git-shell.

The repository is built with the real git program, as root, in a scratch directory under the agent's state directory.
Then it is cloned bare into /home/gitNN/repo and handed to the account. The learner is never given a shell on that
account (its login shell is git-shell), and its home is closed to everyone else."""
import os
import pwd
import shutil
import subprocess
import tempfile

import ladderlib as L

BASE_ENV = {
    "PATH": "/usr/local/bin:/usr/bin:/bin", "LANG": "C.UTF-8", "GIT_CONFIG_NOSYSTEM": "1", "GIT_TERMINAL_PROMPT": "0",
    "GIT_AUTHOR_NAME": "Mira Fenn", "GIT_AUTHOR_EMAIL": "mira@lab.invalid",
    "GIT_COMMITTER_NAME": "Mira Fenn", "GIT_COMMITTER_EMAIL": "mira@lab.invalid",
}


class Work:
    """A scratch work tree with a few helpers. Dates move forward one day per commit so histories look real."""

    def __init__(self, path, home):
        self.path = path
        self.env = dict(BASE_ENV, HOME=home)
        self.day = 0
        self.git("init", "-q", "-b", "master")

    def git(self, *args, check=True, input=None):
        r = subprocess.run(["git", "-c", "safe.directory=*", "-c", "core.hooksPath=/dev/null", *args], cwd=self.path,
                           env=self.env, capture_output=True, text=True, timeout=60, input=input)
        if check and r.returncode != 0:
            raise RuntimeError(f"git {' '.join(args)} failed: {r.stderr.strip()[:300]}")
        return r.stdout

    def write(self, rel, text):
        full = os.path.join(self.path, rel)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w") as f:
            f.write(text)

    def commit(self, message, files=None, remove=()):
        for rel, text in (files or {}).items():
            self.write(rel, text)
        for rel in remove:
            os.unlink(os.path.join(self.path, rel))
        self.day += 1
        when = f"2025-03-{1 + self.day:02d}T10:{self.day:02d}:00+00:00"
        env = dict(self.env, GIT_AUTHOR_DATE=when, GIT_COMMITTER_DATE=when)
        self.env, saved = env, self.env
        try:
            self.git("add", "-A", "-f")
            self.git("commit", "-q", "-m", message)
        finally:
            self.env = saved
        return self.git("rev-parse", "HEAD").strip()


def build_repo(account, build):
    """Create /home/<account>/repo (bare). `build(work)` fills a scratch work tree; branches and tags it creates are kept."""
    home = f"/home/{account}"
    dest = f"{home}/repo"
    pw = pwd.getpwnam(account)
    if os.path.islink(dest) or os.path.isfile(dest):
        os.unlink(dest)
    elif os.path.isdir(dest):
        shutil.rmtree(dest)
    scratch = tempfile.mkdtemp(prefix="git-", dir=L.STATE_DIR)
    try:
        wt = os.path.join(scratch, "wt")
        os.mkdir(wt)
        work = Work(wt, scratch)
        build(work)
        work.git("-c", "protocol.file.allow=always", "clone", "-q", "--bare", wt, dest)
        subprocess.run(["git", "-c", "safe.directory=*", "-C", dest, "remote", "remove", "origin"], env=work.env, check=False,
                       capture_output=True)
        subprocess.run(["git", "-c", "safe.directory=*", "-C", dest, "symbolic-ref", "HEAD", "refs/heads/master"], env=work.env,
                       check=True, capture_output=True)
    finally:
        shutil.rmtree(scratch, ignore_errors=True)
    os.chown(home, pw.pw_uid, pw.pw_gid)
    os.chmod(home, 0o750)
    for root, dirs, files in os.walk(dest):
        for name in dirs + files:
            os.lchown(os.path.join(root, name), pw.pw_uid, pw.pw_gid)
    os.lchown(dest, pw.pw_uid, pw.pw_gid)
    return dest


def build_worktree_repo(account, name, build):
    """Create /home/<account>/<name> as an ordinary repository with a checked-out work tree (the capstone: the learner is the owner and
    works in it with a normal shell). `build(work)` fills a scratch work tree exactly as for build_repo. The scratch clone's own
    `origin` is removed afterwards, so the copy has no remote and no path that points back into the lab's state directory."""
    home = f"/home/{account}"
    dest = f"{home}/{name}"
    pw = pwd.getpwnam(account)
    if os.path.islink(dest) or os.path.isfile(dest):
        os.unlink(dest)
    elif os.path.isdir(dest):
        shutil.rmtree(dest)
    scratch = tempfile.mkdtemp(prefix="git-", dir=L.STATE_DIR)
    try:
        wt = os.path.join(scratch, "wt")
        os.mkdir(wt)
        work = Work(wt, scratch)
        build(work)
        work.git("-c", "protocol.file.allow=always", "clone", "-q", "--no-hardlinks", wt, dest)
        subprocess.run(["git", "-c", "safe.directory=*", "-C", dest, "remote", "remove", "origin"], env=work.env, check=False,
                       capture_output=True)
        head = work.git("rev-parse", "HEAD").strip()
        cloned = subprocess.run(["git", "-c", "safe.directory=*", "-C", dest, "rev-parse", "HEAD"], env=work.env, check=True,
                                capture_output=True, text=True).stdout.strip()
        if head != cloned:
            raise RuntimeError("the cloned history differs from the scratch history")
    finally:
        shutil.rmtree(scratch, ignore_errors=True)
    for root, dirs, files in os.walk(dest):
        for entry in dirs + files:
            os.lchown(os.path.join(root, entry), pw.pw_uid, pw.pw_gid)
    os.lchown(dest, pw.pw_uid, pw.pw_gid)
    return dest


def set_account_password(account, password):
    """Set the Linux password of a git account (same code as the level's own user; the official page says the same)."""
    subprocess.run(["chpasswd"], input=f"{account}:{password}\n".encode(), check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def install_hook(account, name, text):
    """Root-owned server-side hook: the git account can run it but not change it, and the learner cannot read it."""
    path = f"/home/{account}/repo/hooks/{name}"
    pw = pwd.getpwnam(account)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW, 0o750)
    try:
        os.write(fd, text.encode())
        os.fchown(fd, 0, pw.pw_gid)
        os.fchmod(fd, 0o750)
    finally:
        os.close(fd)


def repo_check(account):
    """Infrastructure check: the repository exists and answers to git."""
    dest = f"/home/{account}/repo"
    ok = os.path.isdir(f"{dest}/objects")
    if ok:
        r = subprocess.run(["git", "-c", "safe.directory=*", "-C", dest, "rev-parse", "--verify", "-q", "HEAD"],
                           env=BASE_ENV, capture_output=True)
        ok = r.returncode == 0
    return L.check("repo:" + account, f"The Git repository of {account} is present and readable by git", "infrastructure",
                   "ok" if ok else "fail", "" if ok else "Missing or damaged: use 'Reset this level'.")


def provision_level(ctx, build):
    """Common provisioning of a Git level: the account's password is this level's code, the repository is rebuilt, and the
    workbench terminal (the 'local client') starts clean."""
    account = f"git{ctx.level}"
    set_account_password(account, ctx.secrets["own"])
    build_repo(account, build)
    ctx.reset_role_home("bench")
    return account


def scope_for(ctx, extra=()):
    return L.std_scope(ctx, recreated=[f"the Git repository /home/git{ctx.level}/repo (rebuilt from scratch, the old history is gone)",
                                       "the workbench account's home (bench), including its SSH known_hosts, clones and history", *extra],
                       ended=["all processes owned by bench"])


def checks_for(ctx, manifest):
    import services
    sshd = [c for c in services.infra_checks() if c["id"] == "sshd"]
    return L.common_checks(ctx, manifest, extra=[*sshd, repo_check(f"git{ctx.level}")])
