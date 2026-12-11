"""L29 -- the answer lives on another branch (recreates official 29 -> 30)."""
import gitkit

NUMBER = 29
ROLES = {"target": "bench"}


def provision(ctx):
    code = ctx.secrets["next"]
    rng = ctx.rng("l29")
    decoy = ctx.fake_code(rng)

    def build(w):
        w.commit("Add the project readme", {"README.md": "# service-notes\n\nThis is the production branch. Nothing sensitive is kept here.\n"})
        w.git("checkout", "-q", "-b", "docs")
        w.commit("Draft the usage chapter", {"docs/usage.md": "# Usage\n\n(draft)\n"})
        w.git("checkout", "-q", "master")
        w.git("checkout", "-q", "-b", "old-experiment")
        w.commit("Try another layout (abandoned)", {"README.md": f"# service-notes\n\nTODO: decide on a layout.\nsample value: {decoy}\n"})
        w.git("checkout", "-q", "master")
        w.git("checkout", "-q", "-b", "dev")
        w.commit("Add developer notes with the test login", {
            "README.md": f"# service-notes (developer branch)\n\nTest login for developers only.\n  code: {code}\n"})
        w.git("checkout", "-q", "master")
    gitkit.provision_level(ctx, build)


def scope(ctx):
    return gitkit.scope_for(ctx)


def checks(ctx, manifest):
    return gitkit.checks_for(ctx, manifest)
