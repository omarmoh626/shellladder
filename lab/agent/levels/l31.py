"""L31 -- push a file and let the server's hook answer (recreates official 31 -> 32).

The repository has a real pre-receive hook (root-owned, unreadable for the learner). When the pushed master contains the
requested file, the hook prints the code; the push is accepted. Differences to the official game are logged in
LEVEL_MAPPING.md."""
import gitkit

NUMBER = 31
ROLES = {"target": "bench"}
WANT = "May I come in?"

HOOK = """#!/bin/sh
# ShellLadder level 31: runs on the server for every push. Owned by root: the git account cannot change it.
want='{want}'
code='{code}'
ok=0
while read old new ref; do
  [ "$ref" = "refs/heads/master" ] || continue
  [ "$new" = "0000000000000000000000000000000000000000" ] && continue
  got=$(git cat-file -p "$new:key.txt" 2>/dev/null)
  [ "$got" = "$want" ] && ok=1
done
if [ "$ok" = 1 ]; then
  echo "Push accepted. The access code for the next level: $code"
  exit 0
fi
echo "Push refused: the branch master must contain a file named key.txt with exactly this line: $want" >&2
exit 1
"""


def provision(ctx):
    def build(w):
        w.commit("Add the project readme", {
            "README.md": "# door-notes\n\nYour task this time: add a file named key.txt that contains exactly the line\n\n"
                         f"    {WANT}\n\nand push it to the branch master of this repository. The server checks the push.\n",
            ".gitignore": "*.txt\n",
        })
    account = gitkit.provision_level(ctx, build)
    gitkit.install_hook(account, "pre-receive", HOOK.format(want=WANT, code=ctx.secrets["next"]))


def scope(ctx):
    return gitkit.scope_for(ctx)


def checks(ctx, manifest):
    return gitkit.checks_for(ctx, manifest)
