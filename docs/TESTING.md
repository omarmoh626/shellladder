# Testing

```bash
tests/run.sh                 # everything, ~6 minutes after the first build
SKIP_BROWSER=1 tests/run.sh  # without Playwright
```

`run.sh` uses its **own compose project** (`shellladder-test`, port 18470, own volumes). It never touches your real progress. It starts from `down -v`.

Needs: bash (Linux, WSL, Git Bash), Docker + Compose. The browser step also needs Node and Playwright with Chromium; without them it is reported as *skipped*, not passed.

Behind a TLS-inspecting proxy: `EXTRA_CA_FILE=/path/ca.crt BUILD_ARGS="--build-arg HTTPS_PROXY= --build-arg https_proxy=" tests/run.sh`.

## What runs where

| Part | How | Checks |
|---|---|---|
| 1 Isolation/config | `docker inspect`, `docker exec`, `docker compose config` | no privilege, no socket, no host mounts, loopback-only port, internal lab network, caps, limits, perms of control socket/token/state, UID layout, tool and man-page presence |
| `t01_web_security` | inside the app container, raw HTTP and WebSocket | Host/Origin/cookie/CSRF/CSP, no exec routes, no HTML sinks |
| `t02_level0` | real PTY over the WebSocket | solving L00, submissions, hints, hidden solution, access denials, setuid helper |
| `t03_terminal` | real PTY | Ctrl+C, job control, SIGPIPE default, resize, completion, history, UTF-8, man pages, reconnect/eviction/exit |
| `t04_reset_health` | API + PTY | health verdicts, reset scope, state kept |
| `t05_infra` | with the lab stopped and started by `run.sh` | infrastructure failure reporting and self-recovery |
| Section 3 | restarts, rebuild, shutdown timing | persistence of credentials and progress |
| Section 4 | `reset-all` while sampling `/proc` as another UID | no secret in argv/environ/ps; fresh instance; backup + archive; replay of `t02` |
| `browser_smoke.cjs` | Chromium via Playwright | page flows, terminal size controls, copy, whitespace viewer, app restart → reconnect |
| `t10_batch1` … `t13_batch4` | real PTY from each level's own user (and real ssh, cron, TLS, Git, setuid, restricted shells) | every level solved through its intended mechanic, alternatives, documented mistakes run for real, no future code readable, two fresh-instance replays |
| `t14_sessions` | PTY | shell limit: the shell unused longest makes room; attached shells stay; `reset-all` ends old shells |
| `t15_learning` | API + PTY | Guided/Challenge shape only the presentation; paper cards; "Explain this error" against real command output; retry with explanations hidden; honest record; review schedule |
| `t16_migration` | throw-away databases under /tmp | a version-1 database is migrated after a backup, a failed migration rolls back, a newer database is refused untouched |
| `browser_learning.cjs` | Chromium via Playwright | the same features in the page, including that pasted markup stays text |
| `t17_bridges` | real PTY as `prac00`…`prac08`, real sshd, real TCP, real git | the nine practice exercises are solved through their real mechanics; every claim in a debrief (error text, alternatives, wrong approaches) is run; code never appears in a file the learner can read when it should not; a retry and a fresh instance after `reset-all` work |
| `t19_demos` | real PTY as `prac00`, API | the stored output of every stage of the six pipelines equals what the same command prints in the learner's own shell; the last stage of each is recomputed independently in JavaScript from the files; damaging the files does not change the record; nothing a learner sends can make the app run a command; the record file is root-only |
| `t18_variations` | real PTY as `var01`…`var06`, real sshd, real cron, real git | each of the six variations is solved on three different data sets via "Give me new data" (three different answers, three different data signatures, history kept); wrong-approach and alternative claims are run; locked until the matching ladder level is done; hints and outside-help flags reset with new data |
| `t20_backup.sh` | host shell, the real scripts, real Docker volumes | `scripts/backup.sh` and `scripts/restore.sh`: archive contents and mode, refusal of unsafe or foreign files, confirmation, safety backup, restore after a reset brings back progress, hints, credentials and `/work` files, round trip through the safety backup. Windows `.bat` files are unrun |
| `t21_extra_batch1` | real PTY as `ex01`, `ex02`, `ex04`, `ex06`; real `sudo`, ACLs and the root-owned checker | E01 (streams), E02 (file names), E04 (ACLs), E06 (scripting) solved by typing real commands; near-miss solutions are refused (raw-feed filter, `2>&1` into the pipe, a hard-coded script, a changed input, `chmod 777`, an over-broad fix, seven one-rule-short scripts); the checker prints no code until every item passes; the code is in no readable file; the `sudo` rule is narrow (no shell, no root, no ladder user); four fresh instances replayed |
| `t22_extra_batch2` | real PTY as `ex07`, `ex08`, `ex11`, `ex12`; real `ss`, `nc`, `ps`, `python3`, `sha256sum`, `sudo` and the root-owned checker | E07 (auth-log investigation), E08 (process and socket troubleshooting, three faults), E11 (access review in Python), E12 (file integrity) solved by typing real commands; near-miss solutions are refused (wrong count, scanner as the culprit, retyped or unrelated evidence, hedged observations, a stand-in on the port, a duplicate queue, a restarted lookup, an edited input, a hard-coded answer, an off-by-one limit, a record matched by path only, a touched file reported as changed); the checker prints no code until every item passes and does not name the answers; the code is in no readable file; four fresh instances replayed |
| `t23_extra_batch3a` | real PTY as `ex09`, `ex10`; real `dig`, `curl`, `nc`, `openssl`, a real DNS server, three TLS sites with their own certificates, a real token API, and the root-owned checker | E09 (DNS, reachability or TLS fault for each of three tickets, assigned at random) and E10 (authentication versus authorization, revoking one leaked token) solved by typing real commands; near-miss solutions are refused (two layers swapped, evidence from the wrong failure, the typed name given as the fix, a missing block, a one-word cause, `-k`, `--insecure`, no CA, an old answer pasted into the script, a script that keeps the typed names; 401 and 403 mixed up, the wrong person revoked, the right one and an innocent one revoked, a one-line or contradictory note); the checker prints no code until every item passes; a revoked token is refused on the next request; three fresh instances replayed (E09 layer order and E10 tokens differ, code differs, old code refused) |
| `t24_extra_batch3b` | real PTY as `ex03`, `ex03adm`, `ex05`, `ex05adm`; real `gpasswd`, `usermod`, `chage`, `sudo -l -U`, `visudo`, `/proc` and the root-owned checker and `ladm` | E03 and E05 solved through BOTH terminals (the administrator terminal is refused with `phase_locked` until the investigation passes, and stays refused after every wrong plan or finding); wrong plans and findings are refused; about 60 abusive or malformed `ladm` requests for E03 (numeric GIDs, `-aG sudo`, root lists, `-u 0 -o`, other accounts, option injection, `end-sessions` on root/ladsvc/rungNN) and about 60 refused rule files and requests for E05 (ALL, wildcards, bare programs, negation, includes, backslashes, other people, non-ASCII, oversize) are all refused with the rest of the lab unchanged (hashes of passwd/group, IDs of root, rungNN, exNN, ladsvc); E03 near misses (only part of the changes, lock without expiry, expiry without ending sessions, ending a bystander's session, locking an innocent person, wrong yes/no answers); E05 near misses (a rule too narrow, one operation too many, `purge-records`, one operator only, the nurse added, a program without arguments); an existing session keeps the old group while a new one has the new group (probe log, `id`, `/proc/PID/status`); reset restores everything and closes the gate; three fresh instances replayed for each mission |
| `browser_missions.cjs` | Chromium via Playwright | the optional navigation sections (keyboard, stay open across refresh), variations locked on a fresh game with the reason in the tooltip, sandbox without a code box, a practice exercise from terminal to submit, two terminals for P06 |
| `browser_variations.cjs` | Chromium via Playwright | run right after `t18`: the "Give me new data" dialog (cancel changes nothing), a variation re-solved in the page's own terminal on new data, the data-set count, the record; the terminal reconnects once and stays connected after the shell is replaced |

Tests check outcomes (what a shell prints, what a file's mode is, what an HTTP status is), not how the code is written.

## Not covered

See `STATUS.md`, section "Not tested / known gaps". Anything needing Windows is unrun.
