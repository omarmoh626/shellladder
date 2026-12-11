"""L27 -- clone a Git repository over SSH (recreates official 27 -> 28). The client is the workbench terminal."""
import gitkit

NUMBER = 27
ROLES = {"target": "bench"}


def provision(ctx):
    code = ctx.secrets["next"]

    def build(w):
        w.commit("Add the project readme", {
            "README.md": "# build-notes\n\nNotes for whoever looks after the nightly build next.\n\n"
                         f"The access code for the next level is: {code}\n",
            "CHANGELOG.md": "# Changes\n\n- 0.1: first nightly build\n",
        })
    gitkit.provision_level(ctx, build)


def scope(ctx):
    return gitkit.scope_for(ctx)


def checks(ctx, manifest):
    return gitkit.checks_for(ctx, manifest)
