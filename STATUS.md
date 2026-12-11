# STATUS

States: `todo` · `implemented` · `tested-passed` · `tested-failed` · `blocked`.
Last updated: 2026-12-11, after **Milestone C3** (variations V01–V06) on top of C2 (practice exercises P00–P08) and C1 (Guided/Challenge presentation, study aids, retry, honest record, error explainer, paper cards, review schedule, DB schema v2). Milestone B is complete (levels 25–33 in batch 4).

Where tests ran: Linux 6.18 cloud sandbox (Ubuntu 24.04), Docker Engine 29.9.3 (cgroup v1), Compose v5.7.1, Node 22, Chromium via Playwright. **No Windows machine was available.** Every Windows item is `todo` (unrun).
Evidence: `docs/evidence/batch4-acceptance-run.log` (full run `tests/run.sh` with batches 1–4: **1237 passed, 2 failed**; the 2 failures are two stale `t12` expectations that still said "level 25 is not built", corrected afterwards; see the batch 4 section), `docs/evidence/batch3-acceptance-run.log` (full run with batches 1–3: 984 passed, 2 failed, both stale `t11` expectations, corrected), `docs/evidence/batch1-acceptance-run.log` (full run, **518 passed, 0 failed**: A closure + batch 1), `docs/evidence/milestone-A-acceptance-run.log` (earlier A-only run, 298 passed), `docs/evidence/preflight-sandbox-linux.txt`.

## Milestones
| ID | Name | State |
|----|------|-------|
| A | Runtime + thin slice (launcher, 1 real level, validation, persistence, reset, reconnect) | **tested-passed on Linux/Docker**; Windows parts unrun |
| B | Original progression (levels 1–32 + honest ending L33) | **tested-passed on Linux/Docker**: batches 1 (L01–L08), 2 (L09–L16), 3 (L17–L24) and 4 (L25–L33); Windows parts unrun |
| C | Learning support (Guided/Challenge, bridges, paper cards, replay, variations, review, backup/restore CLI) | **in progress**: C1 (modes, study aids, retry, record, error explainer, paper cards, review schedule, DB migration) and C2 (practice area + bridge exercises P00–P08) and C3 (topic variations V01–V06) tested-passed on Linux/Docker; C4 (pipeline demo, backup/restore) tested-passed on Linux/Docker, Windows `.bat` files unrun; the full `run.sh` re-run is pending |
| D | Practical expansion (E01–E12 + capstone) | todo |
| E | Final validation (full suite, packaging, Windows/browser smoke) | todo |

## Levels
Index N = the level you stand in; its code unlocks N+1. L33 is the official ending page (no puzzle).

| ID | State | Notes |
|----|-------|-------|
| L00 | tested-passed | recreates official 0 → 1 (read the intro file). Official page read 2026-12-11. |
| L01–L08 | tested-passed | batch 1. Official pages bandit2–bandit9 read 2026-12-11 (see `LEVEL_MAPPING.md`). Each solved through the real mechanic from its own UID in a real PTY; debrief "common mistakes" run for real; two fresh-instance replays after `reset-all` |
| L09–L16 | tested-passed | batch 2. Official pages bandit10–bandit17 read 2026-12-11. `t11_batch2` (218 checks): real strings/base64/ROT13/nested-archive work, a real key login against the real sshd (L13, L16), real TCP and TLS services (L14–L16), `nmap` port scan, two fresh-instance replays. Debrief "common mistakes" and alternatives were run for real and several were corrected |
| L17–L24 | tested-passed | batch 3. Official pages bandit18–bandit25 read 2026-12-11. `t12_batch3` (230 checks): `diff`; a real `ssh` login that logs you out again (from the workbench account); two real setuid helpers (one needs two terminals); three real cron jobs (waiting for cron to fire); a pin service brute-forced over one connection; two fresh-instance replays |
| L25–L26 | tested-passed | batch 4. Official pages bandit26–bandit27 read 2026-12-11 (bandit27 is almost empty). `t13_batch4`: a real `ssh` key login to `rung26`, whose passwd shell is `showtext` (`more`); the escape through `more`, the editor and a shell tested in a short terminal, plus two alternatives; L26 entered through the same real login shell, then a real setuid helper |
| L27–L31 | tested-passed | batch 4. Official pages bandit28–bandit32 read 2026-12-11 (all sparse; repository contents are my design). Real git accounts on the real sshd (git-shell), real clones from the workbench, history/branch/tag search, and a root-owned `pre-receive` hook for the push level |
| L32 | tested-passed | batch 4. Real setuid login shell `uppershell`; `$0` escape |
| L33 | tested-passed | official ending: page states level 34 does not exist. Shown as an ending note with a local completion code; the next level (the original capstone) is milestone D |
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
- Official pages for levels 25–33 are read in batch 4, right before those levels are built.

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
- Lab image: `openssh-server` configured through `/etc/ssh/sshd_config.d/10-ladder.conf` (loopback only, no root login, `AllowUsers rung* bench git*`), `cron`, `nmap`, `net-tools`, `lsof`, `tree`, `jq`, `bc`, `zip`, `unzip`, `dnsutils`, `ncurses-bin`. Setuid helpers `do_as` and `suconnect` are used by levels 19–20 (batch 3); `uppershell` waits for level 32.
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

## Milestone B, batch 3 (L17–L24): what was built, what testing changed
- Levels: L17 diff of two lists; L18 starts on the workbench account `bench` and logs in to `rung18` with a real `ssh` (the account's `.bashrc` ends every interactive session); L19 real setuid `rung20-do` (4750, on the overlay file system); L20 real setuid `suconnect`, with two terminals; L21–L23 real `cron` jobs (`/etc/cron.d`, run as the next user; L23 runs files owned by rung23 from a drop folder and deletes them); L24 pin service on port 30002.
- `t12_batch3` found and fixed: the pin service closed the connection while the client was still streaming tries, so the kernel sent a TCP reset that threw away the reply (flaky: a replay got no code). The service now half-closes and drains before closing. Test added for both try orders, three rounds.
- **Real defect found by the harness, fixed:** the lab keeps at most 12 shells and never ended any, so after visiting 12 levels no new terminal could open; also `reset-all` left the old instance's shells running. The agent now ends the shell that nobody has been attached to for longest when room is needed (an attached shell is never taken away; if all 12 are attached the new one is refused as `too_many_sessions`), and `reset-all` ends every old shell and process (`kill` with `all`). `t14_sessions` (8 checks) covers both.
- Test harness: the terminal open timeout is now 40 s (right after `reset-all` plus fast-forward the app provisions every unlocked level in a queue); `openTerm` rejects on a refused terminal instead of waiting; mistake entries may list `alt` outputs; `verifyMistakes` accepts them. A `t11` check for L15 failed once because that instance's code began with `R`: `s_client` without `-quiet` treats such a line as a command (RENEGOTIATING). The content now says so and the check accepts RENEGOTIATING/KEYUPDATE (corrected, not yet re-run).
- Verified, not assumed: `ssh -t host /bin/sh` and `bash --norc` skip the L18 trap; a non-interactive `ssh host cmd` does not read the appended `.bashrc` lines (the skeleton file returns early); `bash` drops the effective user unless `-p`; cron really fires (modification time moves within a minute); `man` pages named by levels 17–24 exist in the lab.
- Run record: `t14_sessions` 8/8, `t11_batch2` 237/238 (the `R` case above), `t12_batch3` 230/230, all on the final batch-3 images. The full `tests/run.sh` (984 passed, 2 failed: the stale t11 expectations) ran just before the session-limit fix; a full run after batch 4 is the definitive one.

## Milestone B, batch 4 (L25–L33): what was built, what testing changed
- Levels: L25 real ssh key login to `rung26` (passwd shell `showtext` = `more`); L26 opens through that real login shell, then a setuid helper; L27–L31 five Git levels (real git accounts with `git-shell` on the lab's sshd, clones from the `bench` workbench; contents: README, history, branches, tags, and a push to a root-owned `pre-receive` hook); L32 `uppershell` login shell (setuid, 4750); L33 the honest ending.
- Lab: `gitkit.py` builds the repositories; the Dockerfile rewrites the passwd shells of `rung26` and `rung32` (checked with `getent` at build time); `uppershell` is installed setuid on the image file system.
- Run record: `t13_batch4` first run found real problems that are fixed: the pager's `ESC =` / `ESC >` sequences leaked into captured output (the test's `stripAnsi` now removes them); a wrapped debrief line broke a text comparison (content wording shortened); git bodies left the shell inside a repository, so a later `git log` opened a pager; `man 5 passwd` is not installed in the lab image (docs now name `man getent` and `man 5 shells`). Final run on the final images: **245 passed, 0 failed**, including one fresh-instance replay of L25–L33 after `reset-all`.
- Documented exception: `/home/rung26/text.txt` is written by the agent with `sys_write`, because the real login shell of rung26 reads it from its own home and rung25 cannot write there. See `LEVEL_MAPPING.md`.
- Full acceptance run `tests/run.sh` with batches 1–4 (`docs/evidence/batch4-acceptance-run.log`, 2026-12-11): **1237 passed, 2 failed, 0 skipped**. Per suite: t01 51, t02 48 (+48 replay), t03 27, t04 26, t06 20, t05 3/8/3, browser smoke (all passed), t10 186, t11 238 (the L15 `RENEGOTIATING` case fixed earlier now passes), t12 228 passed + **2 failed**, t14 8, t13 245. The 2 failures were the two checks in `t12_batch3` that said "level 25 is not built yet": true when written, false now that level 25 exists. They were replaced by "level 25 is unlocked and opens"; that fix has been made but `t12` has not been re-run on its own yet (a targeted re-run is part of the next batch's checks).
- Not covered by this run: Windows, offline start, resource stress, browsers other than Chromium.

## Milestone C1 (learning layer): what was built, what testing changed
- **Presentation modes.** Guided and Challenge change only what the page shows (concepts, command list and docs hints are shown or withheld). Hints, solution reveal, validation and progress are identical. Study aids are served on request at `GET /levels/:id/study` (logged as an event), so Challenge mode loses nothing; it only stops the page from showing them first.
- **Retry with notes closed or open.** A completed level can be retried (`POST /levels/:id/retry`, confirmation required, lab level reset, progress kept). During a retry the debrief is closed, hints and solution reveal are counted separately from the first solve, and the style (`closed-notes` / `open-notes`) is stored. Cancel is available. A retry never edits the first completion.
- **Honest record.** New `completions` table (kind `first` / `retry`, hints used, solution revealed, self-reported outside help). `GET /record` and a "Your record" table. The page does not say "mastered"; one solve is shown as one solve. Outside help is a checkbox the learner sets for themselves.
- **Error explainer.** `POST /explain-error` matches pasted terminal text against a curated table (about 38 entries) whose wording was checked against real messages from the lab image. Unknown text gets "I do not recognise this message, so I will not guess". No command is run and nothing is stored. Rendered with `textContent`.
- **Paper cards.** Reflection card (seven headings plus a level question and a prediction) after the debrief opens, and a generic investigation card. Text only with a copy button: nothing is stored, no editor, no export (SPEC rule 2).
- **Review schedule.** Optional (days default 1, 3, 7; 0–365, non-decreasing). Computed on request from the first-completion times. A due step is marked done by a retry completion or by "I looked at it again". No notification, no penalty.
- **DB schema v2.** Migration adds the columns/tables above, backfills existing completed levels as `first`, takes a `pre-migrate-v1` backup first, and rolls back on failure. A database from a newer version is refused before anything touches it.
- Docs: `docs/LEARNING.md` (new), `docs/TESTING.md` (rows for t10–t16 and the learning browser test).
- Real defects found by the new tests and fixed: `openDb` set `journal_mode=WAL` before checking `user_version`, so a newer database was modified before being refused (t16); native `append(null)` printed the text "null" in the mission panel (browser test, screenshot); a retry confirmation message was wiped by the reload that followed it; a race between the settings sync and the tools toggle overwrote the review-day inputs; the page asked for the debrief during a retry and logged an expected 403.
- Run record on the C1 images (own compose project, port 18470, not the full `run.sh`): `t16_migration` **15 passed, 0 failed** (a frozen v1 schema, backup, rollback, newer DB refused untouched); `t15_learning` **132 passed, 0 failed** (about 28 real commands' terminal output fed to the explainer; modes; study aids; retry; record; cards; review; settings validation; reset-all archive); `browser_learning` **30 passed, 0 failed**; `browser_smoke` **36 passed, 0 failed**; `t12_batch3` re-run **230 passed, 0 failed** (this closes the stale-expectation item from batch 4). The live test volume (a v1 database with all levels completed) migrated to v2 on first start: 34 completions backfilled.
- **Not covered:** a full `tests/run.sh` has not been repeated since C1 (planned at the end of milestone C); Windows; offline start; resource stress; browsers other than Chromium; screen readers.

## Milestone C2 (practice exercises P00–P08): what was built, what testing changed
- Nine optional exercises in a "Practice (optional)" section, labelled as original and not official: P00 sandbox with sample data (no code), P01 manual and `sort`, P02 streams and exit status (a real setuid helper `noisy`), P03 quoting, P04 archive in a scratch directory, P05 an SSH key with a too-open mode against the real sshd, P06 two terminals and a TCP callback service, P07 reading cron fields, P08 a git clone one commit behind its remote. Details and honest limits: `docs/LEARNING.md`, accounts and numbering: `docs/ARCHITECTURE.md`.
- Mechanism: new accounts `prac00`–`prac08` (+`prac05t`) and `var01`–`var06` (+3 ssh targets, created now for C3), numbers 100+k, mission modules `lab/agent/levels/m10k.py`, a `callback` listener kind in `portsvc.py`, a setuid `noisy` helper (image file system, owner `ladsvc`), per-mission derived `own` and `answer` values (`side-own`/`side-answer`, instance `epoch*1000 + seed`), generalised unlock/provision/submit paths in `game.js` and `server.js`, a `/levels/:id/new-seed` route (for variations, C3), page navigation sections, labels and badges. Practice exercises never unlock or complete a ladder level.
- Run record on the C2 images: `t17_bridges` **217 passed, 0 failed** (every exercise solved from its own account, every debrief claim executed, fresh-instance replay); `browser_missions` **21 passed, 0 failed**; `t15_learning` 132/0, `t16_migration` 15/0, `browser_smoke` 36/0 and `browser_learning` 30/0 re-run on the C2 images; `t01_web_security` 51/0.
- Defects found by the new tests and fixed: the sandbox archive had two entries (the expectation said three); a sticky navigation taller than the window made the optional sections unreachable (now scrolls); the line under the code box said "not solved yet" after a correct submit (now refreshed); the "retry recorded" message changed wording (browser test updated); test commands that used `cd` leaked into the next command (subshells).
- Not an artefact of C2: `t04` (needs L00 completed by `t02` first) and `t06` (needs default settings) fail when run alone against a reset game; both depend on the order in `run.sh` and passed in the batch-4 full run. The next full `run.sh` is the definitive check.
- Not covered: Windows; offline start; resource stress; browsers other than Chromium. A full `tests/run.sh` has not been repeated since C1.

## Milestone C3 (topic-group variations V01–V06): what was built, what testing changed
- Six optional variations in a "Variations (optional)" section, each a topic group of the ladder on freshly generated data: V01 search by extension, exact size and executable flag (levels 1–8), V02 three layers of base64/gzip/bzip2/xz/tar (9–12), V03 key login to a service on a port that changes (13–16), V04 setuid helper (17–20), V05 real cron job (21–23), V06 deleted file in a Git history (24–31). Each opens when the last level of its group is finished (locked before that, with the reason). "Give me new data" (after a solve, with a confirmation) recreates the data and the code; hints, solution reveal and wrong-code counters start again for the new data, earlier results stay in the record, and the page shows the number of data sets solved without calling it mastery. Details and limits: `docs/LEARNING.md`.
- Mechanism: lab modules `lab/agent/levels/m201.py`–`m206.py`, content `app/src/content/V01.js`–`V06.js`, accounts `var01`–`var06` (+ ssh/owner helpers `var03t`, `var04t`, `var05t`), `POST /levels/:id/new-seed`, per-seed derived `own`/`answer` values.
- Run record on the final C3 images: `t18_variations` **362 passed, 0 failed** (each variation solved from its own account on three different data sets with three different answers and data signatures; every claim in each debrief run for real; V03 over a real ssh key login, V05 against the real cron daemon, V04 through the real setuid helper; locks and the WebSocket 403 while locked); `browser_variations` **14 passed, 0 failed** (dialog, "Not now", a real `find` in the browser terminal, submit, record); `browser_missions` **24 passed, 0 failed**; `browser_smoke` **36/0** and `browser_learning` **30/0** re-run because `app.js` changed. `t17_bridges` re-run on the same images: **217 passed, 0 failed**.
- Defects found by the new tests and fixed: V01 wrote every file with the target's size (a loop used `size` instead of the file's own size), so dozens of files matched at once; V02 could give the same layer order twice in a row (the layer stack is now chosen from a fixed shuffle indexed by the instance, so consecutive data sets differ), and the first version of that fix used the instance as a number although it is a string like `s2001` (found because the lab refused to provision V02: caught by the next run); a debrief said `gunzip nothere.dat` prints `nothere.dat`, the real message names `nothere.dat.gz`; V04's alternative `./var04-do sh -c 'cat dir/*'` does not work (a shell started by the helper drops the borrowed identity unless started with `-p`), replaced with `grep -r`, and the debrief now states the `bash -p` behaviour that the test verifies; V06's `git grep` alternative printed a stray space in the middle of the code under a 80-column terminal because git started `less`, the alternative now uses `git --no-pager grep`; **page bug found by the browser test's screenshot**: after "Give me new data" the terminal pane could open two sockets (the page's own reconnect and the retry timer for the socket the lab had just ended) and show "Disconnected… Retrying"; `connect()` now clears the timer and detaches the previous socket first (a socket trace shows a single close/open pair and no banner).
- Not covered: Windows; offline start; resource stress; browsers other than Chromium; V05 waits for the real cron daemon (up to about a minute), so it is the slowest mission to test.

## Milestone C4 (pipelines stage by stage, backup and restore): what was built, what testing changed
- **Pipelines, stage by stage (practice area P00).** Six fixed pipelines on the sample data (addresses by request count, status codes, people per department, a repeated line, the largest numbers, archive entries). The lab runs every prefix of each pipeline for real as `prac00` while it sets up the practice area and keeps the first ten lines of each output in a root-only file. The page shows stage, explanation, the pipeline so far and the real output. **Design decision, deliberately not what the earlier plan said:** no new lab operation was added. `CLAUDE.md` locks the operation list (hello, provision, reset, scope, health, attach, kill) and forbids a run-as-user operation, so the recorded output travels as an extra `demos` field of the existing `scope` operation. Nothing a learner types can reach the lab. Limits, stated in `docs/LEARNING.md`: it is a record of the area as it was set up (damaging the files does not change it), and it cannot explain a pipeline of your own.
- **Backup and restore.** `scripts/backup.sh`/`backup.bat` and `scripts/restore.sh`/`restore.bat`; the steps that run in a container live in `scripts/inside/*.sh` (LF) and are shared. A throw-away container sees only the two volumes (no network, no host folder), the file is copied out with `docker cp`. Restore validates the archive (manifest, database, master secret, names only under `data/` or `work/`), asks for the word RESTORE, makes a safety backup first, replaces both volumes, restarts the game. Docs: `docs/BACKUP.md`, README, `docs/TROUBLESHOOTING.md`.
- Run record: `t19_demos` **45 passed, 0 failed** (every stored stage output equals what the same command prints in the learner's own shell; the last stage of each pipeline recomputed independently in JavaScript from the files; no endpoint runs anything the learner sends; the record file is root-only); `browser_missions` **28 passed, 0 failed** (block opens on request, stages and real output, choice of another question); `t20_backup.sh` **24 passed, 0 failed** (real Docker volumes: archive contents and mode, refusal of a missing file, a non-archive, names outside `data/`/`work/`, no secret, wrong confirmation; restore after a reset brings back solved levels, hint count, level-4 code, record and a `/work` file; the safety backup restores too).
- Defects found by the new tests and fixed: two stage explanations were too short to teach anything (the test insists on a minimum); one test checked the game's health seconds after a restart instead of whether the containers were running.
- **Unrun:** `backup.bat` and `restore.bat` have not been run on Windows (they use `findstr`, `for /f` with `powershell -NoProfile` for the timestamp, `docker create/cp/start`). Linux and Windows differ in `docker cp` path handling for `%TEMP%`-style paths, which has not been exercised.

## Morning summary (kept current; read this first)
- **Done and tested on Linux/Docker:** Milestone A closure, Milestone B batches 1–4 (L00–L33), Milestone C1 (learning layer), C2 (practice exercises P00–P08) and C3 (variations V01–V06), see above. Latest numbers: `t13_batch4` 245/0, `t12_batch3` 230/0, `t15_learning` 132/0, `t16_migration` 15/0, `t17_bridges` 217/0, `t18_variations` 362/0, `browser_learning` 30/0, `browser_missions` 24/0, `browser_variations` 14/0, `browser_smoke` 36/0. Full `tests/run.sh` with batches 1–4 (before C1): 1237 passed, 2 failed (stale expectations, fixed and re-run: 230/0).
- **Committed:** see `git log` (one commit per tested batch; C1 is its own commit).
- **Next:** C4 backup/restore CLI + pipeline demo + a full `tests/run.sh`; then Milestone D (E01–E12 and the original capstone).
- **Unrun/unknown:** everything Windows; offline start; resource stress; browsers other than Chromium; a full `run.sh` since C1.
