#!/usr/bin/python3
"""Mission checker for the original practical missions. Run through sudo by the mission's own account (`mission-check`).

It looks at the lab the way the mission author intended and prints plain results: what holds, what does not yet, and why.
It changes nothing except opening the next phase's terminal when the earlier phase is done. The confirmation code is printed
only when every check passes. Files a learner wrote are read AS the learner (never as root), so a link cannot lead it elsewhere."""
import json
import os
import pwd
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, "/opt/ladder")
import ladderlib as L  # noqa: E402
import levels  # noqa: E402
import missionkit as K  # noqa: E402


class V:
    def __init__(self, n, user, phase):
        self.n, self.user, self.phase = n, user, phase
        self.pw = pwd.getpwnam(user)
        self.home = self.pw.pw_dir
        with open(K.truth_path(n)) as f:
            self.data = json.load(f)
        self.results = []
        self._tmp = []

    # -- results
    def check(self, label, ok, detail=""):
        self.results.append((label, bool(ok), detail))
        return bool(ok)

    # -- acting as somebody (a fresh login: the account's CURRENT groups apply)
    def run_as(self, user, argv, timeout=10, cwd=None, env=None, stdin=None):
        pw = pwd.getpwnam(user)
        e = {"HOME": pw.pw_dir if pw.pw_dir != "/nonexistent" else "/", "PATH": "/usr/local/bin:/usr/bin:/bin", "LANG": "C.UTF-8",
             "USER": user, "LOGNAME": user}
        e.update(env or {})

        def drop():
            os.initgroups(user, pw.pw_gid)
            os.setgid(pw.pw_gid)
            os.setuid(pw.pw_uid)
        try:
            r = subprocess.run(argv, preexec_fn=drop, cwd=cwd or "/", env=e, input=stdin, capture_output=True, timeout=timeout)
        except subprocess.TimeoutExpired:
            return 124, "", "timed out"
        except OSError as ex:
            return 127, "", str(ex)
        return r.returncode, r.stdout.decode("utf-8", "replace"), r.stderr.decode("utf-8", "replace")

    def can(self, user, path, perm="r"):
        return self.run_as(user, ["/usr/bin/test", f"-{perm}", path])[0] == 0

    def read(self, path, user=None, limit=1 << 20):
        rc, out, _ = self.run_as(user or self.user, ["/usr/bin/head", "-c", str(limit), "--", path])
        return out if rc == 0 else None

    def sha(self, path, user=None):
        rc, out, _ = self.run_as(user or self.user, ["/usr/bin/sha256sum", "--", path])
        return out.split()[0] if rc == 0 and out else None

    # -- a scratch folder the learner's account owns (unseen inputs for the learner's own programs)
    def scratch(self):
        d = tempfile.mkdtemp(prefix="check-", dir="/var/tmp")
        os.chown(d, self.pw.pw_uid, self.pw.pw_gid)
        os.chmod(d, 0o700)
        self._tmp.append(d)
        return d

    def put(self, path, text, mode=0o644):
        """Write a file as root inside a scratch folder, then hand it to the learner's account."""
        with open(path, "w") as f:
            f.write(text)
        os.chmod(path, mode)
        os.chown(path, self.pw.pw_uid, self.pw.pw_gid)

    def open_gate(self, role):
        open(K.gate_path(self.n, role), "w").close()

    def cleanup(self):
        for d in self._tmp:
            shutil.rmtree(d, ignore_errors=True)


def main():
    user = os.environ.get("SUDO_USER", "")
    m = re.fullmatch(r"ex(0[1-9]|1[0-2])", user)
    if os.geteuid() != 0 or not (m or user == "cap34"):
        print("This command only works from inside a mission terminal.")
        return 2
    n = K.CAPSTONE if user == "cap34" else 300 + int(m.group(1))
    phase = sys.argv[1] if len(sys.argv) > 1 else ""
    if n not in levels.IMPLEMENTED or not os.path.exists(K.truth_path(n)):
        print("This mission is not set up. Use 'Reset this level' in the page.")
        return 2
    mod = levels.load(n)
    v = V(n, user, phase)
    try:
        title = getattr(mod, "TITLE", f"mission {user}")
        print(f"ShellLadder checker: {title}" + (f" ({phase} phase)" if phase else ""))
        try:
            mod.verify(v, phase)
        except Exception as e:  # a checker bug must not look like a learner's mistake
            print(f"  The checker itself failed ({type(e).__name__}). This is a lab problem, not your answer. Try 'Reset this level'.")
            return 3
    finally:
        v.cleanup()
    ok_all = bool(v.results) and all(ok for _, ok, _ in v.results)
    for label, ok, detail in v.results:
        print(f"  {'ok     ' if ok else 'NOT YET'}  {label}")
        if not ok and detail:
            for line in str(detail).splitlines()[:6]:
                print(f"           {line[:200]}")
    final = getattr(mod, "FINAL_PHASE", "")
    if ok_all and phase == final:
        print("\nEvery check passes.")
        print(f"confirmation code: {v.data['answer']}")
        return 0
    if ok_all:
        print(f"\nThis phase is complete.{getattr(mod, 'PHASE_DONE_NOTE', '')}")
        return 0
    print("\nNot all checks pass yet. Nothing was changed by this checker; fix the items marked NOT YET and run it again.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
