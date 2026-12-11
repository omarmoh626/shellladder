# Architecture

```
 Browser ──http/ws──► 127.0.0.1:8470 ──► app container (Node)            lab container (Ubuntu 24.04)
 (xterm.js)                              Express, ws, node:sqlite         root agent labd.py (Python stdlib)
                                         progress DB + master secret      users rung00..rung33, real tools
                                              │                            real PTYs, real files
                                              └── unix socket on shared volume /run/ladder/ctl.sock ──┘
 networks:  front (app, published to 127.0.0.1 only)     labnet (lab only, internal: no route out, no ports)
```

## Trust boundaries

| Component | Runs as | Can do | Cannot do |
|---|---|---|---|
| Browser page | user | call the app's API and terminal WebSocket | anything on the host |
| `app` | uid 11900, read-only rootfs, no caps, `no-new-privileges` | derive credentials, hold progress, call the fixed lab operations | run Docker, read lab files, run arbitrary lab commands |
| `lab` agent `labd.py` | root in the lab container, no-privilege capability set | provision levels, spawn shells as `rungNN`, health checks, reset | reach the internet, touch the host |
| learner shell `rungNN` | uid 11000+N, no capabilities | whatever Linux permissions allow inside the lab | read other levels' homes or passwords, the socket, the token, agent code, manifests |

The control socket lives on a shared volume. Its directory is `root:11900` mode 0750 and the socket is 0660. No lab user is in group 11900 and UID 11900 has no passwd entry in the lab. A random token (0640 `root:11900`) is also required. This is checked from a learner shell in `t02_level0` and `run.sh`.

## Control protocol (fixed operations only)

Frames: `type(1) | length(4, big-endian) | payload`. Types: DATA 0, RESIZE 1, EXIT 2, CTRL 3, REQ 4.
Operations: `hello`, `provision`, `scope`, `reset`, `health`, `kill`, `attach`. There is no operation that runs a command supplied by the caller. `attach` only starts the login shell of the level's own user.

## Optional missions (milestone C and D)

Besides the ladder, the lab hosts missions that are not part of the official chain. They use the same machinery (module in `lab/agent/levels/`, content in `app/src/content/`, same fixed operations) and a numbering that cannot collide with the ladder:

| Mission ids | Lab number | Account (uid/gid) | Notes |
|---|---|---|---|
| `L00`–`L33` | 0–33 | `rung00`–`rung33` (11000+N). A `rung34` account exists in the image only because L33's bookkeeping names a next account; **no mission uses it** (the official chain has no level 34) | the ladder |
| `P00`–`P08` practice | 100+k | `prac00`–`prac08` (11200+k); `prac05t` (11250) is the SSH target of P05 | open from the start; modules `levels/m10k.py` |
| `V01`–`V06` variations | 200+k | `var01`–`var06` (11300+k); `var03t`, `var04t`, `var05t` (11350–11352) are SSH targets | open when the levels they practise are done |
| `E01`–`E12` practical missions (milestone D) | 300+k | `ex01`–`ex12` (11400+k, own group); fictional staff `ph_amira`, `ph_boris`, `nu_dalia`, `nu_emeka`, `hd_farah`, `hd_goran`, `rec_hana`, `fac_ivo` (11600+, `nologin`, no home) and department groups (11700+) | each opens when the levels it builds on are done; built so far: all twelve (E01–E12); E03 and E05 also use their own fictional people and groups (`jml_*`, `sc_*`, groups `jml-*`, `sc-helpdesk`, service account `svc_clinic`) and a separate administrator account each (`ex03adm` 11453, `ex05adm` 11455) |
| `C34` original capstone (milestone D) | **400** (never 313: that would read as an "E13"; `E13` is unknown and returns 404) | `cap34` (11434) investigates; `cap34adm` (11484) is the separate administrator; seven fictional people `cap_amira`, `cap_boris`, `cap_dalia`, `cap_hana`, `cap_vera`, `cap_wim`, `cap_yara` (11650+, `nologin`, home `/srv/clinic/cap`); the export job's account `svc_docexport` (11660); groups `cap-referrals`, `cap-results`, `cap-billing` (11740+) | opens after Level 33; module `levels/m400.py`; checker truth file `/var/lib/ladder/e/34.json` (slot 34 = capstone) |

What differs from a ladder level: a practice or variation mission has no "next" account and hands out no ladder credential. It is given two derived values per seed, `own` (the account password) and `answer` (what the learner submits): `derive('side-own' | 'side-answer', number, instance)`. The instance is `epoch*1000 + seed counter`, so a new seed changes the data without touching ladder credentials, and `reset-all` changes everything. The expected-denial health checks of these accounts use `rung01` as the stand-in for ladder data: a practice account must not read it.

P00's "pipelines, stage by stage" view adds no operation to the lab protocol. The fixed pipeline texts live in `lab/agent/levels/m100.py` (`DEMOS`); the module runs each prefix for real as `prac00` while it provisions the practice area (fixed argv, 10 s limit), keeps the first lines of each output in a root-only file (`/var/lib/ladder-practice/p00-demos.json`, mode 0600), and returns them as an extra `demos` field of the existing `scope` operation. The app route `GET /demos` joins them with the explanations in `app/src/content/demos.js` and refuses to show a pipeline whose stage count differs. Nothing a learner types reaches the lab.

### Practical missions (E): the checker, `sudo`, and what it cannot do

The E missions are tasks, not hidden strings: the learner changes the real system (a script, files, ACLs) and the lab checks the *outcome*. The completion code is therefore not in any file the learner can read. Design (all inside the existing operation list; **no new operation was added** and there is still no "run this command as user X" operation):

- `mission-check` (`/usr/local/bin/mission-check`, root-owned, 0755) runs `sudo -n /opt/ladder/verify_run.py <phase>`. `/etc/sudoers.d/ladder-missions` lets exactly the account `exNN` run that one program, as root, with exactly the three phase arguments (`""`, `investigate`, `remediate`). `/opt/ladder` is mode 0700, so the learner cannot read or edit the checker.
- `verify_run.py` takes the mission from `SUDO_USER` (it must match `exNN`; nothing else is believed), loads the mission module and calls its `verify(v, phase)`. Everything the checker learns about the learner's work it learns **as the learner's own account** (read through `head -c` with fresh-login groups, hash through `sha256sum`, run the learner's program in a scratch folder the learner owns under `/var/tmp`); so a script cannot trick root into reading something the learner could not. The checker never changes the learner's files; it removes only its own scratch folders.
- The truth the checker compares against (the random facts of this instance, and the answer) lives in a root-only JSON file (`/var/lib/ladder/e/NN.json`, directory 0700, file 0600) written by the mission's `provision`. The code is printed only when every check passes and the phase is the mission's final phase.
- For E04 only, the rule also lets `ex04` run `id`, `ls`, `cat`, `test`, `touch`, `tee` as the eight fictional staff accounts, so the learner can test what a person can really do. These accounts own nothing and are in no lab group. E03 has its own eight people (`jml_*`) for the same purpose, so changing their groups, passwords or expiry cannot affect E04.
- Phase gates (used by E03 and E05, tested): a mission module declares `ROLES = {"target": None, "admin": "ex03adm"}` and `GATES = {"admin": missionkit.gate_for("admin")}`. `attach` then refuses the `admin` terminal with `phase_locked` until the root-only gate file exists, which `mission-check investigate` creates when the investigation phase passes. The page shows a friendly "not open yet" banner with a Try-again button. A reprovision or reset removes the gate again (`missionkit.begin`).
- Learner-owned processes (E08 only): the two small services (`queue.py`, `lookup.py`, plus a retired `old-queue.py` in one variant) are started by the provisioning code with `ctx.run_as(learner, ...)`, detached with `setsid`, so they are the learner's own processes and the learner can see, stop and restart them with ordinary commands. They bind only 127.0.0.1 inside the lab network. `op_reset` and a new instance end them with the rest of the learner's processes (`_end_level_processes`) and start them again. A restart of the lab container also stops them (provisioning is idempotent for an unchanged instance, so it does not start them again): the page's "Reset this level" brings the starting situation back. The checker connects to the real ports and reads `/proc`; it does not trust the learner's description.
- Managed services (E09, E10): `ctx.service(name, cfg)` records a small real service; at the end of provisioning `services.ensure` (re)starts it only when the config hash changed, and `restore()` / `watchdog()` bring it back after a lab restart. A service is a Python script in `/opt/ladder/svc` (`cfg["script"]`, a plain `*.py` name, default `portsvc.py`; E09 uses `netsvc.py`, E10 `apisvc.py`) run as the lab services account `ladsvc` (UID 11800): the script reads its config and key files as root, binds its sockets, then drops to `ladsvc`. The config is stored root-only under `/var/lib/ladder/svc/`. Data the **running** service must read or write (E09's per-check value, E10's revoked-token list) lives in `/var/lib/clinic-svc/eNN` (`ladsvc` 0700, parent root 0755): it cannot be under `/var/lib/ladder`, which is root-only 0700, so the dropped service could not reach it (a defect the first run of the tests found: every site printed `token=unavailable`). Learner accounts cannot read or write either directory. E09 binds a UDP DNS port (5353) and three TLS ports on 127.0.0.1; E10 binds 127.0.0.1:8100. The checker (root) writes the E09 value and reads the E10 revocations as files; it never opens a connection as anyone else.
- Limits, stated plainly: the checker tests outcomes on inputs it prepares, so a stage-by-stage explanation (E01's `stages.txt`) is checked only for length and count, never for correctness; a learner who has read this file knows the shape of the checks, which is fine for a teaching tool, but each mission also tests an input the learner has not seen where that matters.

### Delegated administration for E03 and E05 (`ladm`)

SPEC §8 says remediation must be a separate phase with explicitly provided administrative access, and that the puzzle account itself must not get it. E03 (group memberships, locks, sessions) and E05 (sudo rules) are administrative by nature, so each has a **separate administrator account** (`ex03adm`, `ex05adm`; the second terminal) that opens only after the mission's investigation phase passed. No real root is ever given to anybody:

- `/usr/local/bin/ladm` runs `sudo -n /opt/ladder/ladm.py ARGS`. `/etc/sudoers.d/ladder-missions` lets exactly `ex03adm` and `ex05adm` (not `ex03`/`ex05`) run that one program, with no argument pattern: **every check is inside the program**. It first checks `SUDO_USER` against its policy table and `SUDO_UID` against the real account, then that the mission's gate file exists, then the request.
- It never builds a shell command line. The accepted requests are a short fixed list (E03: `list`, `gpasswd -a|-d PERSON GROUP`, `usermod -L|-U PERSON`, `chage -E 0|-1|YYYY-MM-DD PERSON`, `chage -l`, `passwd -S`, `end-sessions PERSON`; E05: `list`, `sudoers-show`, `sudo-list PERSON`, `sudo-test PERSON RUNAS CMD [ARG…]`, `install-sudoers` with the file on standard input). Every PERSON and GROUP must be an **exact string** of the mission's own fixed fictional set (so numeric IDs such as 11900, comma lists, `root`, `sudo`, `ex03`, `rungNN`, `ladsvc` and anything starting with `-` cannot be named), the real tools are run with absolute paths, a clean environment and no stdin, and options that select an ID, a home, a shell or "non-unique" simply do not exist.
- `install-sudoers` reads standard input (so the learner's own shell opens the file with the learner's permissions: no path can lead root elsewhere), accepts at most 8 KB of plain ASCII, parses each line against one small grammar (`WHO ALL=(svc_clinic) NOPASSWD: /usr/local/clinic/bin/PROGRAM ARGS` with `WHO` one of five fictional people or `%sc-helpdesk`; every program with its arguments written out or `""`), refuses Defaults, aliases, `!`, wildcards, `ALL`, `#include`/`@include`, backslashes and anything else with the line number and a reason, then **re-renders the file itself** from what it parsed, checks it with `visudo -cf`, and installs it atomically as root:root 0440 under a name without a dot (`/etc/sudoers.d/clinic-helpdesk`; sudo silently ignores sudoers.d files whose names contain a dot).
- `sudo-list` and `sudo-test` use `sudo -l -U PERSON [-u RUNAS -- CMD ARGS]`, which only asks sudo and never runs the command. The checker alone runs the permitted operations for real, as the fictional people, with a fixed argv.
- The E05 broad rule (`%sc-helpdesk ALL=(ALL) NOPASSWD: ALL`) is real but unreachable: no learner account can become a `sc_*` person (no sudo rule, no login shell, random unknown password), so it is a teaching object, not a hole. `t24` asserts this from the learner's side.
- E03's people carry a random, never-shown password hash so that "locked" and "expired" mean something; they have no login shell and are not allowed by `sshd`. Each person has a small "session probe" process started at provisioning with that person's groups (the page's reset and a new instance end them), so a learner can see an existing session keep its old groups while a new login gets the new ones.

`sshd` allows only `rung* bench git* prac05t var03t var04t var05t` to log in. The service host `portsvc.py` gained one listener kind, `callback` (P06): it reads one port number and connects back to that port on 127.0.0.1 to send a fixed line; it refuses ports below 1024 and its own port. P02's `noisy` is a setuid helper (owner `ladsvc`, group `prac02`, mode 4750, on the image file system like the other helpers) whose only job is to print.

### The capstone (C34): what is new, and what is not

The capstone reuses the E-mission machinery unchanged (root-owned `mission-check` through one narrow `sudo` rule with the phases `""`, `investigate`, `remediate`; truth in a root-only JSON; the phase gate; `ladm`). New parts, all inside the existing fixed operation list (still no operation that runs a command for the caller):

- **A third `ladm` policy** (`cap34adm`, dispatching to `lab/agent/ladm_cap.py`). The requests: `list`, `gpasswd -a|-d`, `usermod -L|-U`, `chage -E`, `passwd -S` (the last four through the E03 handlers, restricted to the seven people and three groups), `docs-mode FOLDER MODE`, `cron-install` (one line on standard input, at most 1 KB of ASCII, exactly five strictly validated time fields, the user must be `svc_docexport`, the command must be the exact export script; it renders `/etc/cron.d/clinic-export` itself, root-owned 0644, written atomically), `cron-remove NAME`, `cron-restore NAME` (only the four cron files of the incident; restore writes the original text back), `purge-outbox`, `token-list`, `token-revoke|token-restore KEYID` (the id must exist in the service's table). **Every change has an inverse** (except emptying the outbox), so a slip never forces a restart of the mission. Nothing from the caller reaches a shell or becomes a path.
- **A document service** (`lab/agent/svc/docsvc.py`, 127.0.0.1:8134, run as `ladsvc`): a table of hashed bearer tokens, a revocation list that is read again on every request, `401` (missing, invalid or revoked credential) versus `403` (not allowed), and an access log with the key id (never the token). Its own request lines are written live; the rest of the logs are synthetic and written at provisioning (the page says so).
- **A real git repository** built as a normal work tree in the learner's home (`gitkit.build_worktree_repo`), whose history holds two tokens and a commit that deletes the file.
- **Real cron facts** (checked against `man 8 cron` and in this lab, not assumed): a file in `/etc/cron.d` whose name contains a dot is ignored; a file not owned by root or writable by group/others is ignored; a job of an account expired with `chage -E 0` does not run, one of a merely locked account does. `ladm list` and the checker mirror these rules; the checker also runs the active export command exactly as cron would (as `svc_docexport`, `/bin/sh`, small environment), while the real cron daemon runs the installed job too (`t25` waits for a real run of a once-a-minute job).
- **"Switch everything off" cannot pass**: the checker makes real requests and real logins in both directions (the legitimate credentials work, the exposed and the retired ones are refused; every person reaches exactly their folders in a fresh login; the export runs and writes every letter; the unrelated clean-up job is untouched). The learner cannot stop the document service itself (no operation touches it); the live-request check would catch a stopped service if one were ever stopped.

## Credentials

`derive(purpose, level, instance) = base62(HMAC-SHA256(master_key, "ladder/v1/<purpose>/<level>/<instance>"))`, 32 characters. The master key is generated on first start into the `data` volume (mode 0600, uid 11900). The lab never receives it. The app pushes the values a level needs (`own` password, `next` code) when it provisions that level. They are sent over the socket and written by the agent; `chpasswd` receives them on stdin only. No secret appears in argv or in a process environment (tested by sampling `/proc` and `ps` as another UID while provisioning and resetting).

The lab keeps a per-level **manifest** (root-only, `/var/lib/ladder/manifests`) with expected file paths, owner, mode and SHA-256. Health checks compare against it and can say "changed by the learner" without ever printing contents.

`instance` increments only on *Reset all progress*. A level reset keeps the instance, so credentials stay stable. The provisioning fingerprint is `i<previous level instance>-<this level instance>`; when it changes the lab wipes and rebuilds that level.

## Terminals

The agent allocates a PTY with `pty.fork`, drops to the level user (`initgroups`, `setgid`, `setuid`), builds a clean environment, and `exec`s the user's passwd shell with `argv[0] = -<shell>` so it is a true login shell (startup files and, later, custom shells behave as on a real login). SIGPIPE is restored to the default (Python ignores it, which would change pipeline behaviour).

Sessions persist in the agent with a 64 KiB scrollback ring. Reconnecting after a browser or app disconnect re-attaches to the same shell and replays the ring. A lab restart or level reset ends shells; the page says so. A second viewer evicts the first. The agent keeps at most 12 shells: when a 13th is needed, the shell nobody has been attached to for longest is ended (a shell somebody is attached to is never taken away; if all twelve are attached, the new one is refused with `too_many_sessions`). `reset-all` ends every shell and every process of the old instance (`kill` with `all`), so old shells neither survive the reset nor hold slots.

## Web protections

Host header allowlist (DNS-rebinding), exact Origin check for state-changing requests and WebSocket upgrades, `HttpOnly; SameSite=Strict` stateless HMAC session cookie, JSON-only bodies, CSP (`script-src 'self'`, no inline script, `frame-ancestors 'none'`), no use of HTML-injection sinks in the front end (tested by a source scan and by construction: all dynamic text uses `textContent`).

## Setuid

The lab does not set `no-new-privileges`, and keeps setuid helpers on the image filesystem (not tmpfs, not volumes, which can be `nosuid`). A real compiled helper owned by `rung01:rung00` with mode `4750` is exercised by health check `setuid` and by `t02_level0`. Capabilities are dropped to the minimum the root agent needs (`CHOWN DAC_OVERRIDE FOWNER FSETID KILL SETGID SETUID SYS_CHROOT AUDIT_WRITE NET_BIND_SERVICE`); setuid-to-non-root needs no capability.

## Known limits

- Docker on this dev host used cgroup v1. Docker Desktop (WSL 2) uses cgroup v2. Limits are declared in compose and verified only on v1 here.
- A learner who is root on their own PC can of course read Docker volumes. The design defends against the *learner account inside the lab*, not the machine owner.
- The app container has outbound internet through the default bridge (it needs none after build). The lab has none.
