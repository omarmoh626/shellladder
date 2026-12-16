# ShellLadder: guide for a teacher or reviewer

## What it is
A local Linux training game for learning practical command-line, permissions, services and access-management skills. It is **inspired by** OverTheWire Bandit (not affiliated; all text and credentials are original). The learner works in a **real Linux terminal in the browser** (a real pseudo-terminal into a real Ubuntu 24.04 container). There is no simulated terminal and no canned command responses: commands act on real files, users, groups, permissions, processes, services, cron and Git.

## What is in it
- **Ladder, levels 0-33.** Levels 0-32 recreate the official Bandit transitions 0→1 … 32→33 with original wording; level 33 is the honest ending (the official chain says level 34 does not exist, and so does this game).
- **Learning layer.** Guided and Challenge modes (presentation only), three individually revealed hints, a separate solution reveal, a post-solve explanation of every command and common mistake (each claim is run against the real tools), an "explain this error" helper, retry modes, a review schedule, and copyable paper cards. There is deliberately **no notes editor**: the learner takes notes on paper.
- **Practice and variations.** Nine bridge exercises (P00-P08) and six topic variations (V01-V06) that give new data each time.
- **Twelve original missions (E01-E12).** Real tasks checked by outcome: streams, file names, ACLs, scripting, log investigation, processes and sockets, DNS/HTTP/TLS, authn vs authz, joiner/mover/leaver, scoped sudo, access review in Python, file integrity. E03 and E05 have a separate administrator terminal that opens only after the investigation phase passes.
- **Original capstone C34** (the 34th playable mission, labelled original, not an official level): a fictional clinic's document-service incident that combines earlier skills: a contractor with access after their contract ended, a scheduled job that never ran because of its file name, and a test credential left in Git history and visible in the service log. The learner investigates, then remediates with a separate administrator account, then verifies. Switching everything off does not pass.

## How to run it
See the README: Docker Desktop, then `scripts\start.bat` (Windows) or `bash scripts/start.sh` (macOS/Linux), then http://localhost:8470/. Plan about 10 minutes for the first build.

## Safety design (worth reading)
- Real Linux, but contained: no privileged containers, no host networking, no Docker socket and no host folders inside any container; the lab network has no internet.
- Localhost only: published on `127.0.0.1`; the app checks the `Host` header and the WebSocket `Origin`; the session cookie is HttpOnly and SameSite=Strict.
- The web app talks to the lab through one root-only unix socket with a short fixed list of operations. There is **no** operation that runs a command supplied by the caller.
- Learner accounts are separated from the control code by file permissions; passwords and completion codes are generated locally (HMAC from a local secret), never shipped, never shown early.
- Setuid really works (some levels need it); this is the one place the lab is deliberately less locked down, and it stays inside the unprivileged container. See `docs/ARCHITECTURE.md`.

## How it was tested, and what was not
- `tests/run.sh` runs 19 sections through the real stack (real PTY over WebSocket, real Docker, real sshd, cron, TLS, Git, sudo; Chromium for the page). Last full run: **3075 passed, 0 failed, 0 skipped** (`docs/evidence/d4-acceptance-run.log`, about 22 minutes, Linux Docker Engine).
- `STATUS.md` states what is `tested-passed`, what is not, and why. `LEVEL_MAPPING.md` records how each level relates to the official pages.
- **Not tested:** the Windows launchers and Docker Desktop on WSL 2; the macOS script; offline start; resource stress; browsers other than Chromium. Milestone E (final validation on Windows) is open.
- The capstone's logs are synthetic; the learner cannot stop its document service (equivalent "switch it off" attempts are covered and fail).

## Suggested way to review it in class
1. Run it, finish Level 0, and read the hints and the post-solve explanation.
2. Try a Guided and a Challenge run of the same level.
3. Read `docs/LEARNING.md` (how the learning rules map to the code) and `docs/ARCHITECTURE.md` (trust boundaries).
