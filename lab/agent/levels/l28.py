"""L28 -- a secret that was removed from the files but not from the history (recreates official 28 -> 29)."""
import gitkit

NUMBER = 28
ROLES = {"target": "bench"}


def provision(ctx):
    code = ctx.secrets["next"]
    head = "# stage-notes\n\nNotes for the staging environment.\n\n"

    def build(w):
        w.commit("Add the project readme", {"README.md": head + "Nothing here yet.\n"})
        w.commit("Add the staging login for the new colleague", {
            "README.md": head + f"Staging login (temporary)\n  user: staging\n  code: {code}\n"})
        w.commit("Add a short usage section", {"USAGE.md": "# Usage\n\nRun the staging job from the CI page.\n"})
        w.commit("Take the staging login out of the readme", {
            "README.md": head + "Staging login (temporary)\n  user: staging\n  code: xxxxxxxx\n"})
    gitkit.provision_level(ctx, build)


def scope(ctx):
    return gitkit.scope_for(ctx)


def checks(ctx, manifest):
    return gitkit.checks_for(ctx, manifest)
