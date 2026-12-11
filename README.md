# ShellLadder

A local Linux training lab for learning practical command-line skills, **inspired by** [OverTheWire Bandit](https://overthewire.org/wargames/bandit/). It is not affiliated with OverTheWire. All wording, credentials and branding here are original.

You get a browser page with a **real Linux terminal** (a real pseudo-terminal into a real Ubuntu container). Commands act on real files, users, permissions and processes. Nothing is simulated.

> **Project status: Milestone A of five is done.** Level 0 (the recreation of official 0 → 1) is playable end to end. Levels 1–32, the E01–E12 missions and the capstone are **not built yet**. See [`STATUS.md`](STATUS.md) for exactly what is built and what was tested.

## Windows 10 quick start

1. Install **Docker Desktop** and start it. Wait until it says *Engine running*. Use Linux containers (the default).
   Requirements and installer: <https://docs.docker.com/desktop/setup/install/windows-install/>
2. (Optional) run the read-only check: right-click `scripts\preflight.ps1` → *Run with PowerShell*, or
   `powershell -ExecutionPolicy Bypass -File scripts\preflight.ps1`
3. Double-click **`scripts\start.bat`**. The first run downloads and builds images (several minutes). Later runs take seconds.
4. Your browser opens **http://localhost:8470/**. If it does not, open that address yourself.

| Action | File |
|---|---|
| Start / open | `scripts\start.bat` |
| Stop (progress kept) | `scripts\stop.bat` |
| Restart | `scripts\restart.bat` |
| Rebuild and recreate containers (progress kept) | `scripts\repair.bat` |
| Show container state and recent logs | `scripts\status.bat` |
| Delete **everything** including progress | `scripts\wipe-everything.bat` |

Port busy? Copy `.env.example` to `.env` and change `LADDER_PORT`.

> **Windows status:** the `.bat` and `.ps1` files were written on Linux and have **not been run on Windows yet**. The Linux/Docker parts were tested (see below). Expect to report any launcher problem so it can be fixed.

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

More: [`docs/TESTING.md`](docs/TESTING.md), [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md), [`LEVEL_MAPPING.md`](LEVEL_MAPPING.md), [`CLAUDE.md`](CLAUDE.md), [`SPEC.md`](SPEC.md).

## Honest limitations (today)

- Only Level 0 exists. Level 1 unlocks after Level 0 and is reported as "not built yet".
- No Windows run has happened. Docker Desktop's WSL 2 backend (cgroup v2) is untested; limits and setuid behaviour were verified on a Linux Docker engine only.
- No reviewing/spaced-repetition, Guided/Challenge toggle, variations or paper-card export yet (Milestone C).
- `sshd` and `cron` are installed in the lab image but not started: no level needs them yet.
