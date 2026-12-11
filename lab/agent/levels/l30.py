"""L30 -- the answer hangs off a tag, not a branch (recreates official 30 -> 31)."""
import gitkit

NUMBER = 30
ROLES = {"target": "bench"}


def provision(ctx):
    code = ctx.secrets["next"]

    def build(w):
        first = w.commit("Add the project readme", {"README.md": "# release-notes\n\nThere is nothing to find on the branch itself.\n"})
        w.commit("Document the build steps", {"BUILD.md": "# Build\n\nRun make.\n"})
        w.git("tag", "v0.1", first)
        w.git("tag", "-a", "-m", "First tagged release", "v1.0")
        blob = w.git("hash-object", "-w", "--stdin", input=f"{code}\n").strip()
        w.git("tag", "-a", "-m", "kept for the release manager", "secret", blob)
    gitkit.provision_level(ctx, build)


def scope(ctx):
    return gitkit.scope_for(ctx)


def checks(ctx, manifest):
    return gitkit.checks_for(ctx, manifest)
