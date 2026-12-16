<div align="center">

# ShellLadder

**A real Linux lab in your browser, for learning practical command-line, permissions and access-management skills.**

![License: MIT](https://img.shields.io/badge/license-MIT-blue) ![Requires Docker](https://img.shields.io/badge/requires-Docker-2496ED) ![Tests: 3075 passing (Linux)](https://img.shields.io/badge/tests-3075%20passing%20(Linux)-brightgreen) ![Windows: untested](https://img.shields.io/badge/Windows-untested-orange)

</div>

![ShellLadder, Level 0: a real terminal in the page](docs/img/level0.png)

## Why this exists

I'm a cybersecurity student (Network+/Security+) learning practical Linux and identity and access management, and [OverTheWire Bandit](https://overthewire.org/wargames/bandit/) is the classic way to do it. My login to the real Bandit servers kept getting rejected, so instead of waiting I built my own: same idea, same learning path, but running on **your own machine**, with nothing to log into and nothing to get locked out of.

ShellLadder is inspired by Bandit and **not affiliated with OverTheWire**. Every word, password and puzzle here is original; no official passwords or walkthrough text were copied.

## What you get

- **A real Linux terminal in the browser.** A real pseudo-terminal into a real Ubuntu 24.04 container. Commands act on real files, users, permissions, processes, cron, Git and sshd. Nothing is simulated and there are no canned answers.
- **Levels 0-33.** Levels 0-32 follow the official Bandit transitions (SSH key logins, cron jobs, setuid programs, TLS services, Git hooks, restricted shells...). Level 33 is the honest ending: the official game says there is no level 34, and so does this one.
- **A learning layer.** Guided and Challenge modes, three hints you reveal one at a time, a separate solution button, a post-solve explanation of every command and common mistake, an "explain this error" helper, retry modes and a review schedule.
- **Paper notes, on purpose.** There is no notes editor. The page gives you copyable cards to write on paper, because writing by hand helps it stick.
- **Practice and variations.** Nine bridge exercises and six topic variations that give you new data every time.
- **Twelve original missions (E01-E12).** Real tasks you fix and the lab checks by outcome: log investigation, ACLs, scripting, DNS/HTTP/TLS, authn vs authz, joiner/mover/leaver, scoped sudo and more.
- **An original capstone.** A fictional clinic's document service has an incident: a contractor still has access, a nightly job silently never runs, and a test credential is hiding in Git history. You investigate in one terminal, fix it in a separate administrator terminal, then verify. Switching everything off does not pass. It is clearly labelled original, not an official Bandit level.

![The capstone incident page](docs/img/capstone.png)

## What you need first: Docker

ShellLadder runs its Linux lab inside **Docker**, so it never touches your own system. Docker is the only thing you install; everything else (Node, Python, the lab tools) is built inside the containers.

| Your computer | Install this |
|---|---|
| Windows 10/11 | [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) (use Linux containers, the default) |
| macOS | [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/) |
| Linux | [Docker Engine and the Compose plugin](https://docs.docker.com/engine/install/) |

Also: about 5 GB free disk, 4 GB RAM, and internet for the first build (a few minutes). Podman is not supported or tested.

## Run it

**1. Get the code:** `git clone https://github.com/omarmoh626/shellladder.git` (or use *Code → Download ZIP* and unpack it).
**2. Start Docker** (Docker Desktop must say *Engine running*).
**3. Start ShellLadder:**

- **Windows:** double-click **`scripts\start.bat`**
- **macOS / Linux / WSL:** `bash scripts/start.sh`
- **Any system, no scripts:** open a terminal in the folder with `docker-compose.yml` and run `docker compose up -d --build`

**4. Open <http://localhost:8470/>** (the script opens it for you). Start with Level 0.

To stop it (your progress is kept): `scripts\stop.bat`, `bash scripts/stop.sh` or `docker compose down`.

| Action (Windows) | File | macOS/Linux |
|---|---|---|
| Start / open | `scripts\start.bat` | `scripts/start.sh` |
| Stop (progress kept) | `scripts\stop.bat` | `scripts/stop.sh` |
| Restart | `scripts\restart.bat` | `docker compose restart` |
| Rebuild containers (progress kept) | `scripts\repair.bat` | `docker compose up -d --build` |
| Container state and recent logs | `scripts\status.bat` | `docker compose ps` |
| Back up / restore progress | `scripts\backup.bat`, `scripts\restore.bat` | `scripts/backup.sh`, `scripts/restore.sh` |
| Delete **everything** including progress | `scripts\wipe-everything.bat` | `docker compose down -v` |

Port 8470 busy? Copy `.env.example` to `.env` and change `LADDER_PORT`. Something wrong? See [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md); a read-only check is in `scripts/preflight.ps1` (Windows) and `scripts/preflight.sh`. On a school or company network that inspects TLS, the first build can fail at `npm ci`; the troubleshooting page explains the fix.

> **Honest status:** all 3075 automated checks ran on Linux with Docker Engine ([evidence](docs/evidence/d4-acceptance-run.log)). The Windows launchers, Docker Desktop on WSL 2 and the macOS script are written but **have not been run yet**. If a script fails, `docker compose up -d --build` does the same thing without the wrapper; please open an issue with the output. Details: [`STATUS.md`](STATUS.md).

For a teacher or reviewer: [`docs/FOR_REVIEWERS.md`](docs/FOR_REVIEWERS.md). More: [`docs/TESTING.md`](docs/TESTING.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/LEARNING.md`](docs/LEARNING.md), [`LEVEL_MAPPING.md`](LEVEL_MAPPING.md).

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
