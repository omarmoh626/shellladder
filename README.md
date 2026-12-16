# ShellLadder

A local Linux training lab for learning practical command-line skills, **inspired by** [OverTheWire Bandit](https://overthewire.org/wargames/bandit/). It is not affiliated with OverTheWire. All wording, credentials and branding here are original.

You get a browser page with a **real Linux terminal** (a real pseudo-terminal into a real Ubuntu container). Commands act on real files, users, permissions and processes. Nothing is simulated.

> **Project status (Linux/Docker tested; Windows not run yet).** What is built: the recreation of official levels 0 → 33 (levels 0–32 are puzzles; 33 is the honest ending: the official chain says level 34 does not exist, and so does this game); the learning layer (Guided and Challenge modes, three hints per level, post-solve explanations, practice and bridge exercises, topic variations, paper cards); twelve **original** practical missions E01–E12 (labelled separately); and one **original capstone**, the 34th playable mission (a clinic document-service incident with separate investigation and administrator terminals), which is **not** an official Bandit level. See [`STATUS.md`](STATUS.md) for exactly what was tested, what failed and what was never run (everything on Windows).

## Run it on your own machine

You need **Docker** (Linux containers), about 5 GB of free disk, 4 GB of RAM and internet for the first build. Nothing else: Node, Python and the lab tools are all inside the containers. The page only listens on `127.0.0.1` (your own machine); it is not meant to be exposed to a network.

**Get the code:** `git clone <this repository's URL>` (or download the ZIP from GitHub and unpack it), then open a terminal in the folder that contains `docker-compose.yml`.

### Windows 10/11
1. Install **Docker Desktop** and start it. Wait until it says *Engine running*. Use Linux containers (the default).
   Requirements and installer: <https://docs.docker.com/desktop/setup/install/windows-install/>
2. (Optional) run the read-only check: right-click `scripts\preflight.ps1` → *Run with PowerShell*.
3. Double-click **`scripts\start.bat`**. The first run downloads and builds images (several minutes). Later runs take seconds.
4. Your browser opens **http://localhost:8470/**. If it does not, open that address yourself.
5. No `.bat` handy? In a terminal in the project folder: `docker compose up -d --build`, then open the address above.

### macOS, Linux, WSL
Install Docker (Docker Desktop on macOS; Docker Engine plus the compose plugin on Linux), then in the project folder:

```bash
bash scripts/preflight.sh   # optional, read-only
bash scripts/start.sh       # first run builds the images; opens http://localhost:8470/
bash scripts/stop.sh        # stop (progress kept)
```

On a network that inspects TLS (a school or company proxy) the first build can fail at `npm ci`; see `docs/TROUBLESHOOTING.md`.

| Action | File |
|---|---|
| Start / open | `scripts\start.bat` |
| Stop (progress kept) | `scripts\stop.bat` |
| Restart | `scripts\restart.bat` |
| Rebuild and recreate containers (progress kept) | `scripts\repair.bat` |
| Show container state and recent logs | `scripts\status.bat` |
| Delete **everything** including progress | `scripts\wipe-everything.bat` |

Port busy? Copy `.env.example` to `.env` and change `LADDER_PORT`.

> **Platform status:** the whole test suite (3075 checks) ran on Linux with Docker Engine. The Windows `.bat`/`.ps1` launchers, Docker Desktop with WSL 2, and the macOS path (`scripts/start.sh`) were written but **have not been run yet**. If a launcher fails, `docker compose up -d --build` is the same thing without the wrapper; please open an issue with the output.

## Playing

- The page opens the right terminal for the level automatically. There is no outer SSH login to copy passwords into.
- Each level has an objective, study aids (concepts, commands to investigate, documentation to read), three hints revealed one at a time, a separate solution button, and a code box.
- Find the **access code** in the lab and paste it into the page. Spaces around it are trimmed and the page tells you when that happened. The terminal itself never changes what you type.
- **Check lab health** tells infrastructure problems (broken lab, dead service) apart from restrictions that are part of the puzzle. It never solves anything and never repairs anything.
- **Reset this level** restores that level's starting state. It lists what will be recreated, ended and kept. Your progress is kept.
- Copy text by selecting it. `Ctrl+C` copies when text is selected and interrupts the program otherwise. `Ctrl+Shift+V` pastes.
- Notes: use your paper notebook. The app deliberately has no notes feature. After a level it shows a question to answer on paper.
- Your persistent scratch folder is `/work/<your user>` inside the lab.

## Where your data lives

Docker named volumes (they survive `stop`, `restart`, `repair`, rebuilds):

| Volume | Holds |
|---|---|
| `shellladder_data` | progress database, master secret, automatic backups |
| `shellladder_work` | your `/work` files |
| `shellladder_ctl` | control socket (recreated each start) |

Only `scripts\wipe-everything.bat` (or `docker compose down -v`) deletes them. Automatic database backups are made before schema migrations and before *Reset all progress*. Manual backup and restore: `scripts\backup.bat` and `scripts\restore.bat` (Linux: `scripts/backup.sh`, `scripts/restore.sh`), see `docs/BACKUP.md`.

## Safety model in one paragraph

The web page is published on `127.0.0.1` only and rejects other Host/Origin values. The lab container has no internet route and no published ports, is not privileged, has no Docker socket and mounts no host folders. The web app cannot run commands: it talks to the lab through one root-only unix socket with a fixed list of operations. Learner accounts (`rung00`…) cannot read the socket, the agent code, the provisioning records or the next level's credentials. Details: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## For developers

```bash
tests/run.sh          # full acceptance run in its own compose project (port 18470); never touches your real progress
SKIP_BROWSER=1 tests/run.sh
bash scripts/preflight.sh
```

For a teacher or reviewer: start with [`docs/FOR_REVIEWERS.md`](docs/FOR_REVIEWERS.md). More: [`docs/TESTING.md`](docs/TESTING.md), [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md), [`LEVEL_MAPPING.md`](LEVEL_MAPPING.md), [`CLAUDE.md`](CLAUDE.md), [`SPEC.md`](SPEC.md).

## Honest limitations (today)

- No Windows run has happened. Docker Desktop's WSL 2 backend (cgroup v2) is untested; limits and setuid behaviour were verified on a Linux Docker engine only. The `.bat` and `.ps1` files are written but unrun.
- Tests ran in a Linux cloud sandbox with Chromium only; other browsers, offline start and resource stress are untested (see `STATUS.md`).
- The capstone's logs are synthetic (written when the mission is prepared); only the document service's own access lines and the export job's own lines are live. Its time-based job is checked by the checker running the job's exact command as cron would; the real cron daemon also runs an installed job (tested with a once-a-minute job).
- Notes are on paper only. The page offers copyable cards, never a notes editor.

## License

MIT, see [`LICENSE`](LICENSE). ShellLadder is inspired by OverTheWire Bandit and is not affiliated with it; all wording and credentials are original. Do not use it to attack real systems: everything here is a closed lab.
