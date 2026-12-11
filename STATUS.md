# STATUS

States: `todo` · `implemented` · `tested-passed` · `tested-failed` · `blocked`.
Last updated: 2026-12-11, end of **Milestone A**.

Where tests ran: Linux 6.18 cloud sandbox (Ubuntu 24.04), Docker Engine 29.9.3 (cgroup v1), Compose v5.7.1, Node 22, Chromium via Playwright. **No Windows machine was available.** Every Windows item is `todo` (unrun).
Evidence: `docs/evidence/milestone-A-acceptance-run.log` (full run, 298 checks passed, 0 failed; re-run after the final Dockerfile, start.bat and browser-check changes), `docs/evidence/preflight-sandbox-linux.txt`.

## Milestones
| ID | Name | State |
|----|------|-------|
| A | Runtime + thin slice (launcher, 1 real level, validation, persistence, reset, reconnect) | **tested-passed on Linux/Docker**; Windows parts unrun |
| B | Original progression (levels 1–32 + honest ending L33) | todo |
| C | Learning support (Guided/Challenge, bridges, paper cards, replay, variations, review, backup/restore CLI) | todo |
| D | Practical expansion (E01–E12 + capstone) | todo |
| E | Final validation (full suite, packaging, Windows/browser smoke) | todo |

## Levels
Index N = the level you stand in; its code unlocks N+1. L33 is the official ending page (no puzzle).

| ID | State | Notes |
|----|-------|-------|
| L00 | tested-passed | recreates official 0 → 1 (read the intro file). Official page read 2026-12-11. |
| L01–L32 | todo | milestone B. Level 1 unlocks after L00 and is shown as "not built yet" (API 409), never as a fake shell |
| L33 | todo | official ending: page states level 34 does not exist |
| E01–E12 | todo | milestone D |
| CAP | todo | original capstone, milestone D |

## Milestone A checklist
| Item | State | Evidence / note |
|------|-------|------|
| Sandbox preflight (`scripts/preflight.sh`) | tested-passed | `docs/evidence/preflight-sandbox-linux.txt` |
| Windows preflight `scripts/preflight.ps1` | todo (unrun) | written, never executed |
| Windows launchers `scripts/*.bat` | todo (unrun) | CRLF verified with `file`; never executed. `start.bat` builds only when an image is missing |
| Offline start (SPEC §2: play with no internet after first build) | todo (untested) | `start.bat` no longer forces a build and `app/Dockerfile` no longer needs a remote BuildKit frontend, but no start was ever tried with the network cut |
| Official page check (index, 0, 0→1, 34) | tested-passed | recorded in `LEVEL_MAPPING.md`. Needed `overthewire.org` allowed in the session network |
| Compose stack builds and runs | tested-passed | clean `down -v` → build → up in every run |
| Lab agent: fixed ops, PTY mux, token + socket perms | tested-passed | `run.sh` section 1, `t02`, `t03` |
| L00 provisioning, validation, hints, solution reveal | tested-passed | `t02_level0` (47 checks, run twice incl. fresh replay after reset-all) |
| SQLite progress, instances, event log, migration backup | tested-passed (partly) | progress/instances/reset-all/backup file/archive row tested. **Migration path with an older schema not tested** (only v1 exists) |
| Web UI | tested-passed (Chromium only) | `browser_smoke.cjs`, 24 checks |
| Host/Origin/cookie/CSRF/CSP protections | tested-passed | `t01_web_security` (51 checks incl. forged Host/Origin over HTTP and WS) |
| Reconnect to running session | tested-passed | `t03` (same `$$`, scrollback replay, background job survives, eviction) and browser (app container restarted: browser observed the Disconnected status and banner via a MutationObserver, then auto-reconnect, same shell) |
| Lab restart / app restart / rebuild keep credentials + progress | tested-passed | `run.sh` section 3: snapshots A=B=C=D identical |
| Level reset scope | tested-passed | `t04`: readme/owner/mode restored, learner files and processes gone, `/work` and progress kept, same credential |
| Health check: infra vs expected restriction vs learner change | tested-passed | `t04`, `t05` (lab stopped → `infrastructure_problem`, 503 on reset, recovers by itself) |
| Setuid works under the runtime | tested-passed | health check `setuid`; `suid_probe` prints real 11000 / effective 11001 |
| No secrets in argv/environ/ps during provision and reset | tested-passed | `/proc` + `ps` sampled for 22 s as another UID while `reset-all` and `reset` ran |
| Clean shutdown | tested-passed | lab stops in ≤10 s with open shell + background job, exit code 0, "bye" in log |
| Resource limits declared | implemented, inspected only | `PidsLimit`, memory, CPUs read back via `docker inspect`. **Not stress-tested** |

## Required-test list from SPEC §12, as of Milestone A
| Requirement | State |
|---|---|
| Every original challenge solvable | 1 of 33 built (L00): tested-passed. Rest: todo |
| Correct/incorrect submissions | tested-passed for L00 (wrong, empty, whitespace-trimmed, repeat). **Rate limit (429) untested** |
| Normal users cannot read validation secrets or future flags | tested-passed for what exists. The "next level password file" denial is only proven against a real file with another UID, because L01 does not exist yet; from `rung00` it currently reads "No such file" |
| SSH/key and restricted-shell entry not bypassed | todo (no such level yet). Shell is the passwd login shell with argv0 `-bash`: tested |
| Setuid, scheduler, TLS, coordination, Git hooks, resizing | setuid + resizing tested-passed. Scheduler/TLS/coordination/Git: todo |
| Reset operations stay in scope | tested-passed for L00 |
| Credentials and progress survive restart/rebuild | tested-passed |
| Fresh variants solvable across seeds | todo (milestone C). Reset-all gives a fresh instance with a different code: tested |
| Remediation tests | todo (milestone D) |
| Solutions hidden until requested | tested-passed (API payloads and shipped JS contain no hint/solution text) |
| Background processes, shutdown, reconnect | tested-passed |
| UI cannot be injected through learner-controlled content | tested-passed by source scan (no HTML sinks) + CSP. No dynamic learner content is rendered yet, so **no injection payload test** exists |
| Local endpoints cannot launch host commands / accept untrusted origins | tested-passed |

## Not tested / known gaps (Milestone A)
- Windows 10: launchers, PowerShell preflight, Docker Desktop (WSL 2, cgroup v2) behaviour, Windows line-ending handling. **Run `scripts\preflight.ps1` then `scripts\start.bat` and report what happens.**
- Browsers other than Chromium. Keyboard-only use and contrast were designed for but not audited.
- Pager (`less`/`man`) at small vs large terminal sizes: `stty size` resize tested at 10 and 30 rows; interactive pager not exercised.
- Submission rate limit, `PUT /settings` persistence across reload, reset-all via the page button (API path tested).
- Sandbox build needed the `docker-compose.build-ca.yml` overlay because this sandbox inspects TLS. A normal network should not. Not verified without it.
- Official pages for levels 1–32 not read yet (by design, read in batches before each level is built).

## Fixes made while testing (for the record)
- `python3-minimal` has no `asyncio`: switched to `python3`.
- `strings` was missing (`binutils`): added.
- Front end built the hint list from revealed hints only, so a new hint never showed. Fixed; browser test caught it.
- Health flagged a missing future-level password file as a lab fault. Missing is safe; fixed to "not created yet".
- 42-column terminal in a side-by-side layout: restructured so the terminal gets ≥80 columns at 1366 px.
- Reconnect notice scrolled out of view after replay: agent now marks end of replay, page prints the note after it.
