# STATUS

States: `todo` · `implemented` · `tested-passed` · `tested-failed` · `blocked`.
Last updated: 2026-12-11, after **Milestone B batch 2** (levels 9–16).

Where tests ran: Linux 6.18 cloud sandbox (Ubuntu 24.04), Docker Engine 29.9.3 (cgroup v1), Compose v5.7.1, Node 22, Chromium via Playwright. **No Windows machine was available.** Every Windows item is `todo` (unrun).
Evidence: `docs/evidence/batch1-acceptance-run.log` (full run `tests/run.sh`, **518 checks passed, 0 failed**: A closure + batch 1), `docs/evidence/milestone-A-acceptance-run.log` (earlier A-only run, 298 passed), `docs/evidence/preflight-sandbox-linux.txt`.

## Milestones
| ID | Name | State |
|----|------|-------|
| A | Runtime + thin slice (launcher, 1 real level, validation, persistence, reset, reconnect) | **tested-passed on Linux/Docker**; Windows parts unrun |
| B | Original progression (levels 1–32 + honest ending L33) | **in progress**: batches 1 (L01–L08) and 2 (L09–L16) tested-passed; batches 3–4 todo |
| C | Learning support (Guided/Challenge, bridges, paper cards, replay, variations, review, backup/restore CLI) | todo |
| D | Practical expansion (E01–E12 + capstone) | todo |
| E | Final validation (full suite, packaging, Windows/browser smoke) | todo |

## Levels
Index N = the level you stand in; its code unlocks N+1. L33 is the official ending page (no puzzle).

| ID | State | Notes |
|----|-------|-------|
| L00 | tested-passed | recreates official 0 → 1 (read the intro file). Official page read 2026-12-11. |
| L01–L08 | tested-passed | batch 1. Official pages bandit2–bandit9 read 2026-12-11 (see `LEVEL_MAPPING.md`). Each solved through the real mechanic from its own UID in a real PTY; debrief "common mistakes" run for real; two fresh-instance replays after `reset-all` |
| L09–L16 | tested-passed | batch 2. Official pages bandit10–bandit17 read 2026-12-11. `t11_batch2` (218 checks): real strings/base64/ROT13/nested-archive work, a real key login against the real sshd (L13, L16), real TCP and TLS services (L14–L16), `nmap` port scan, two fresh-instance replays. Debrief "common mistakes" and alternatives were run for real and several were corrected |
| L17–L32 | todo | batches 3–4. The next unbuilt level unlocks but is shown as "not built yet" (API 409), never as a fake shell |
| L33 | todo | official ending: page states level 34 does not exist |
| E01–E12 | todo | milestone D |
| CAP | todo | original capstone, milestone D |

## Milestone A closure (done in this session)
| Item | State | Evidence / note |
|------|-------|------|
| Pager (`more`, `less`) at 24, 6 and 50 rows; `v` in `more` starts the editor on a file | tested-passed | `t06_limits_pager` (20 checks). Facts learned and written into the test: `more` from a pipe prints `--More--` without a percentage and shows rows−1 lines; `v` works only for a real file (a pipe gives a bell) |
| Submission rate limit (429) | tested-passed | `t06`: per level, 20 per minute (`LADDER_SUBMIT_MAX`), first 429 at request 16 in that test's own mix, recovers after the window |
| `PUT /settings` validation and persistence, incl. reload | tested-passed | `t06` (API) and `browser_smoke` (reload keeps theme/size) |
| Reset-all through the page button (phrase gating, fresh code) | tested-passed | `browser_smoke` |
| Injection inertness (HTML in shell output and in the clipboard helper) | tested-passed | `browser_smoke`: rendered as text, no element created |
| Keyboard path (first Tab = skip link, skip link focuses the terminal, F8 leaves the terminal) | tested-passed | `browser_smoke`. Found and fixed: the page auto-focused the terminal on load (a keyboard trap) |
| Accessible names, WCAG contrast of text | tested-passed | `browser_smoke` (Chromium only; not a full audit) |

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
| Every original challenge solvable | 9 of 34 built (L00–L08): tested-passed, incl. two fresh-instance replays. Rest: todo |
| Correct/incorrect submissions | tested-passed (wrong, empty, whitespace-trimmed, repeat, wrong after completion). Rate limit tested |
| Normal users cannot read validation secrets or future flags | tested-passed for L00–L08: from each level's own UID, the next password file and home are denied (EACCES), the next code appears in exactly one file the level hands out (grep over the readable trees) |
| SSH/key and restricted-shell entry not bypassed | todo (no such level yet). Shell is the passwd login shell with argv0 `-bash`: tested |
| Setuid, scheduler, TLS, coordination, Git hooks, resizing | setuid + resizing tested-passed. Scheduler/TLS/coordination/Git: todo |
| Reset operations stay in scope | tested-passed for L00 |
| Credentials and progress survive restart/rebuild | tested-passed |
| Fresh variants solvable across seeds | todo (milestone C). Reset-all gives a fresh instance with a different code: tested |
| Remediation tests | todo (milestone D) |
| Solutions hidden until requested | tested-passed (API payloads and shipped JS contain no hint/solution text) |
| Background processes, shutdown, reconnect | tested-passed |
| UI cannot be injected through learner-controlled content | tested-passed by source scan (no HTML sinks) + CSP, plus a browser test that prints HTML in the terminal and pastes it in the clip field |
| Local endpoints cannot launch host commands / accept untrusted origins | tested-passed |

## Not tested / known gaps (Milestone A)
- Windows 10: launchers, PowerShell preflight, Docker Desktop (WSL 2, cgroup v2) behaviour, Windows line-ending handling. **Run `scripts\preflight.ps1` then `scripts\start.bat` and report what happens.**
- Browsers other than Chromium. Keyboard-only use and contrast are tested in a narrow way (see closure table), not audited. Screen readers: untested.
- Resource-limit stress test (fork bomb, memory hog): limits are declared and read back, never stressed.
- Migration from an older database schema: only schema v1 exists, so the path is untested (planned with milestone C).
- Sandbox build needed the `docker-compose.build-ca.yml` overlay because this sandbox inspects TLS. A normal network should not. Not verified without it.
- Official pages for levels 9–32 not read yet (by design, read in batches before each level is built).

## Fixes made while testing (for the record)
- `python3-minimal` has no `asyncio`: switched to `python3`.
- `strings` was missing (`binutils`): added.
- Front end built the hint list from revealed hints only, so a new hint never showed. Fixed; browser test caught it.
- Health flagged a missing future-level password file as a lab fault. Missing is safe; fixed to "not created yet".
- 42-column terminal in a side-by-side layout: restructured so the terminal gets ≥80 columns at 1366 px.
- Reconnect notice scrolled out of view after replay: agent now marks end of replay, page prints the note after it.
- Batch 1 test-harness bug: `t.run()` returned the echoed command and prompt redraws, so the first t10 run showed 33 false failures. Added `t.sh()` (markers on the same input line) and used it in the batch suites.
- L04 provisioning could overwrite its own NUL byte with the `ESC ( 0` sequence or the high byte (positions collided), so a "binary" file could pass `grep -I`. Fixed: distinct positions, set last. Found by the fresh-instance replay (about 9% per instance).
- L04's "common mistake" `file *` only fails inside `inhere`. Mistake entries now carry an optional `cwd` that the test harness honours.

## Milestone B, batch 1 (L01–L08): what was built
- Lab image: `openssh-server` configured through `/etc/ssh/sshd_config.d/10-ladder.conf` (loopback only, no root login, `AllowUsers rung* bench git*`), `cron`, `nmap`, `net-tools`, `lsof`, `tree`, `jq`, `bc`, `zip`, `unzip`, `dnsutils`, `ncurses-bin`. Setuid helpers `do_as`, `suconnect`, `uppershell` compile but **no level uses them yet** (batch 3/4).
- Root agent supervises sshd, cron and per-level port services (`services.py`, `svc/portsvc.py`, user `ladsvc` UID 11800). Health check reports sshd/cron. Not exercised by a level yet.
- App: levels L01–L08 content (3 hints, solution reveal, debrief), `GET /levels/:id` returns `terminals` and an optional `earned` credential, WebSocket upgrade refuses unknown roles.
- Tests: `levelkit.mjs`, `solutions.mjs`, `t10_batch1.mjs` (186 checks).

## Milestone B, batch 2 (L09–L16): what was built and what testing changed
- Lab: `ncat`, `socat`, `telnet` added; `/etc/ssh/ladder_keys/%u` as the only authorized-keys source (root-owned); `pam_motd` removed from sshd's PAM stack (a "minimized system" notice appeared at login); `LevelCtx.make_ssh_key` (fresh ed25519 pair, public half installed in a root-owned file); `LevelCtx.clean_temp` (a level's reset and provisioning remove the learner's files in /tmp, /var/tmp, /dev/shm without following symlinks).
- Services: the agent now waits until a service's ports answer before it reports provisioning done. Found by the fresh-instance replay: `nc` right after `reset-all` got nothing because the new service was still starting.
- `portsvc.py`: `echo` is byte-for-byte (a real echo service); `password`/`key` listeners treat bytes followed by 0.4 s of silence as a line. Before this, `nmap -sV` needed 167 s against the L16 services; now about 95 s.
- Content corrections found by running the tools: L04 pointed to `man reset`, which does not exist in the lab (now says so); L09 `file` sometimes reported "OpenPGP Public Key" for random noise (the level now redraws until `file` says plain data); `openssl s_client host:port` is accepted as a destination (a wrong "mistake" entry was removed); `-quiet` still prints certificate warnings on stderr; the L13 "damaged key" test appended text after the END line, which OpenSSH ignores.
- `levelkit.verifyDocs`: every `man X` page named by a level must exist in the lab image. Checked once by a lab-side probe for all 38 names (all present after the L04 fix); it is part of `t11` from the next run on.
- Test harness: `t.sh()` with same-line markers (see batch 1).

## Morning summary (kept current; read this first)
- **Done and tested on Linux/Docker:** Milestone A closure, Milestone B batches 1 and 2 (L00–L16). Full `tests/run.sh`: 518/518 after batch 1; `t11_batch2` alone 218/218 after batch 2. A full run with batch 2 included is still to be done.
- **Committed:** see `git log` (one commit per tested batch).
- **Next:** batch 3 (L17–L24): diff, a login that logs you out (workbench terminal), two setuid helpers, three cron levels, the pin brute-force service.
- **Unrun/unknown:** everything Windows; offline start; resource stress; browsers other than Chromium.
