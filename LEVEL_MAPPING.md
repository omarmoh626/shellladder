# LEVEL_MAPPING

Maps each official Bandit transition to its local ShellLadder equivalent.
Official source: https://overthewire.org/wargames/bandit/ (index and level pages).
All wording and credentials here are original. No official text or passwords are reproduced.

Numbering: "Level N" is where you stand. The page "Level N+1" explains how to get from N to N+1.
Official baseline read: **2026-12-11** (spec said 2026-12-10).

## Confidence labels
- **verified-official** — I read the current official page this session and implemented what it states.
- **official-sparse** — current official page omits internals. Implementation follows historical observation; needs implementation verification.
- **not-yet-read** — page not yet checked. Implemented only later, after reading.

## Table (Milestone A fills row 0→1; rows are checked in small batches before each level is built)

| Official transition | Local ID | Official page | Confidence | State | Local mechanic / difference |
|---|---|---|---|---|---|
| 0 → 1 | L00 | bandit0, bandit1 | verified-official | milestone A | See below. |
| 1 → 2 | L01 | bandit2 | verified-official | batch 1: implemented | `rung01` home holds a file named `-` (owner rung02, group rung01, 0640). The code is a fresh HMAC value. Same lesson: a lone dash means standard input; use `./-`. |
| 2 → 3 | L02 | bandit3 | verified-official | batch 1: implemented | Home holds a file with that exact name. Learner meets option parsing, `--`, quoting and Tab completion. Verified: `cat "--spaces in this filename--"` fails with `unrecognized option`, `cat ./"--spaces..."` works. |
| 3 → 4 | L03 | bandit4 | verified-official | batch 1: implemented | `inhere/.unlisted` (0640). Plain `ls inhere` prints nothing; `ls -la` shows it. |
| 4 → 5 | L04 | bandit5 | verified-official | batch 1: implemented | Ten files `-file00`..`-file09`. Nine are binary (NUL plus a byte above 0x7f; every third also has the sequence ESC ( 0 that really switches the terminal charset). One is plain text. The text file position is chosen per instance. |
| 5 → 6 | L05 | bandit6 | verified-official | batch 1: implemented | 100 files in 20 directories (`maybe00`..`maybe19`), each with `-file1`..`-file3`, `spaces file1` and `.hidden`. Exactly one file matches all three properties. Decoys: executable text, same-size binary, near sizes. File and directory names need quoting. |
| 6 → 7 | L06 | bandit7 | verified-official | batch 1: implemented | Target `rung07.dat` somewhere under a random location (owner rung07, group rung06, 0640, 33 bytes) plus decoys that match two of the three properties. `find /` prints many permission errors: the learner has to deal with stderr (`2>/dev/null`). |
| 7 → 8 | L07 | bandit8 | verified-official | batch 1: implemented | `data.txt`, 6000 lines of `word<TAB>code`. Decoys: million, millions, billionth, thousandth. One line starts with `millionth`. |
| 8 → 9 | L08 | bandit9 | verified-official | batch 1: implemented | `data.txt` with 10001 lines: 1000 distinct codes each repeated 10 times, plus one unique line, shuffled. `uniq` only compares neighbours, so `sort` first. |
| 9 → 10 | L09 | bandit10 | verified-official | batch 2: implemented | `data.txt` is 18 000 bytes of noise with ten planted strings. Three start with a run of `=`: the code and two decoys that hold words. `file` is made to say plain `data` (the level redraws the noise until it does). `grep` on the file alone only reports "binary file matches". |
| 10 → 11 | L10 | bandit11 | verified-official | batch 2: implemented | `data.txt` is a base64 text (76-column lines) of one sentence with the code. The code is not in the file in clear text. |
| 11 → 12 | L11 | bandit12 | verified-official | batch 2: implemented | `data.txt` is the ROT13 form of one sentence with the code. Digits stay as they are (ROT13 touches letters only). |
| 12 → 13 | L12 | bandit13 | verified-official | batch 2: implemented | `data.txt` is an `xxd` dump of seven stacked layers (gzip, bzip2, tar in a shuffled order, each format at least once) around one sentence with the code. Home is writable here (not on the official server); the tmp directory is the recommended habit. Reset removes the learner's files in /tmp. |
| 13 → 14 | L13 | bandit14 | verified-official | batch 2: implemented | Real OpenSSH server in the lab (loopback only, port 22), account `rung14` with a root-owned `AuthorizedKeysFile`. The key `sshkey.private` (ed25519, owner rung14, group rung13, 0640) is created per provisioning. No separate hint file: the three in-app hints take that role. |
| 14 → 15 | L14 | bandit15 | verified-official | batch 2: implemented | Service on 127.0.0.1:30000 run by the unprivileged `ladsvc` user: one line in, the next code out. The service configuration with the codes is root-only. |
| 15 → 16 | L15 | bandit16 | verified-official | batch 2: implemented | TLS service on 127.0.0.1:30001 with a self-signed certificate (EC, 10 years, kept across restarts). `s_client -quiet` is needed; without it the client reports DONE and the answer is usually lost. The CONNECTED COMMANDS behaviour (Q, R, k, K) is real. |
| 16 → 17 | L16 | bandit17 | verified-official | batch 2: implemented | Five listeners on random ports in 31000-32000 per instance: three plain echo, one TLS echo, one TLS service that answers with a sentence and a private SSH key for `rung17`. Echo is byte-for-byte, so a TLS echo port keeps the connection open. The key is saved by the learner, so ssh enforces mode 600 (real UNPROTECTED PRIVATE KEY FILE error). |
| 17 → 18 | L17 | bandit18 | verified-official | batch 3: implemented | `passwords.old` and `passwords.new`, 100 lines each, identical except one line, which holds the next code. `diff` shows it; the line marked `>` is the new one. Same lesson. |
| 18 → 19 | L18 | bandit19 | verified-official | batch 3: implemented | The terminal for this level is the workbench account `bench` (labelled as such). The learner logs in to `rung18` with a real `ssh` and the earned password (shown in the level box). `rung18`'s `.bashrc` ends with a farewell line and `exit`, so an interactive login is cut off at once. `ssh rung18@localhost cat readme` works because a command run through ssh is non-interactive. |
| 19 → 20 | L19 | bandit20 | verified-official | batch 3: implemented | `rung20-do`, a real setuid binary (4750, owner rung20, group rung19) that runs a command with the effective identity of rung20. It sits in the home on the image overlay file system, not on a volume. |
| 20 → 21 | L20 | bandit21 | verified-official | batch 3: implemented | `suconnect`, a real setuid binary (4750, owner rung21, group rung20). It connects to a local port you choose, reads one line, compares it with the code of this level and, if equal, sends the next code. The learner runs a listener of their own in a second terminal (the level lists two terminals). |
| 21 → 22 | L21 | bandit22 | verified-official | batch 3: implemented | Real cron job in `/etc/cron.d/ladder-rung22`, every minute, run as rung22. The root-owned script copies rung22's code to a randomly named file in `/tmp` and makes it world-readable. The job runs once at provisioning so the file exists immediately. |
| 22 → 23 | L22 | bandit23 | verified-official | batch 3: implemented | Same pattern; the output name is the md5 of a sentence that contains the user name, so the learner has to read the script and repeat the computation for rung23. |
| 23 → 24 | L23 | bandit24 | verified-official | batch 3: implemented | A real cron job as rung24 runs every executable file in `/var/spool/rung24/foo` that is owned by rung23, then deletes it. The folder is `drwxrwx-wx root rung24`: the learner can add files but not list them. The job kills a script after 60 s. |
| 24 → 25 | L24 | bandit25 | verified-official | batch 3: implemented | Service on 127.0.0.1:30002 (run by `ladsvc`): one line of `<code> <four digits>` per try, the connection stays open after a wrong try. The pin is random per instance. |
| 25 → 26 | L25 | bandit26 | not-yet-read | todo (B) | restricted login shell, PTY resize |
| 26 → 27 | L26 | bandit27 | not-yet-read | todo (B) | official-sparse expected |
| 27 → 28 | L27 | bandit28 | not-yet-read | todo (B) | Git client/server |
| 28 → 29 | L28 | bandit29 | not-yet-read | todo (B) | official-sparse expected |
| 29 → 30 | L29 | bandit30 | not-yet-read | todo (B) | official-sparse expected |
| 30 → 31 | L30 | bandit31 | not-yet-read | todo (B) | official-sparse expected |
| 31 → 32 | L31 | bandit32 | not-yet-read | todo (B) | official-sparse expected |
| 32 → 33 | L32 | bandit33 | not-yet-read | todo (B) | shell wrapper escape |
| 33 → 34 | L33 | bandit34 | verified-official (ending) | milestone B | Official page states that level 34 does not exist. We keep that ending. |
| (original) | CAP | none | n/a | todo (D) | ORIGINAL capstone. Not an official Bandit level. |
| (original) | E01–E12 | none | n/a | todo (D) | ORIGINAL extension missions. |

## Row detail: 0 → 1 (L00)

**Official facts read 2026-12-11**
- Level 0 page: goal is to log in with SSH to the official host on a non-standard port with a given public username and password. (Login is the task.)
- Level 1 page: the password for the next level sits in a file named `readme` in the home directory. Commands listed: `ls`, `cd`, `cat`, `file`, `du`, `find`. Page also tips learners to keep their own notes.
- Level 34 page: says level 34 does not exist yet.
- Index page: levels are linked as per-level pages; each page explains how to reach that level from the previous one.

**Local implementation**
- Official step "log in with SSH" is replaced on purpose. The user's real problem is that the official login rejects them. The browser opens `rung00` automatically. SSH/key authentication is kept as a real task later (13 → 14).
- `rung00` has a real home dir with a real file named `readme`. Owner `rung01`, group `rung00`, mode `0640`. `rung00` reads it through group permission. The file holds the access code for level 1.
- Access codes are 32 characters, derived by HMAC-SHA256 from a local master secret that only the `app` container holds. The lab never sees the master secret.
- `rung01` password file `/etc/ladder_pass/rung01` is owned by `rung01`, mode `0400`. `rung00` cannot read it. That denial is an expected restriction, not a fault.

**Known differences**
- No SSH login step for level 0 (intentional).
- Terminal is a browser PTY into the lab container instead of SSH from the learner's machine.
- File ownership/modes are my design. I did not verify the live official file modes (the official pages do not state them).

**Sources and confidence**: verified-official for the objective; implementation details are original.

## Batch 1 detail: 1 → 2 … 8 → 9 (L01–L08)

**Official facts read 2026-12-11** (own-word summaries; no official wording or passwords copied)
- Page `bandit2` (1 → 2): the password is in a file called `-` in the home directory.
- Page `bandit3` (2 → 3): the password is in a file called `--spaces in this filename--` in the home directory.
- Page `bandit4` (3 → 4): the password is in a hidden file in the `inhere` directory.
- Page `bandit5` (4 → 5): the password is in the only human-readable file in `inhere`; page tips `reset` for a scrambled terminal.
- Page `bandit6` (5 → 6): somewhere under `inhere`: human-readable, 1033 bytes in size, not executable.
- Page `bandit7` (6 → 7): somewhere on the server: owned by user bandit7, group bandit6, 33 bytes.
- Page `bandit8` (7 → 8): the password is in `data.txt` next to the word `millionth`.
- Page `bandit9` (8 → 9): the password is in `data.txt`, the only line that occurs just once.

**Local implementation (all levels 1–8)**
- Each level has a real login `rungNN` (UID 11000+N). Its home is real. Files that hold the next code are owned by the next user, group = this level user, mode 0640. The level user reads them through group permission. The next password file `/etc/ladder_pass/rung(N+1)` and the next home are denied (tested).
- The terminal opens the level user's passwd shell directly (no SSH step for these levels, as in level 0). The SSH step returns for 13 → 14 and later.
- Codes are 32 characters from HMAC-SHA256 of the local master secret; `reset-all` gives a new instance and new codes (replayed twice in the tests).
- Placement of files and decoys is deterministic per instance (derived from the level secrets) so a level reset re-creates the same layout.

**Known differences**
- Official hosts tell the learner to log in with SSH on every level. Here the browser opens the terminal for the unlocked level.
- Official file names and sizes were matched where the page states them (`-`, `--spaces in this filename--`, `inhere`, 1033 bytes, 33 bytes). Everything else (number of files, decoys, location of the 33-byte file, line counts) is my own design; the official pages do not state those internals.
- On the official server L06 hides the file among system directories. Here the file lives under `/srv`, `/opt` and similar locations that the lab image really has, with decoys beside it.

## Batch 2 detail: 9 → 10 … 16 → 17 (L09–L16)

**Official facts read 2026-12-11** (own-word summaries; no official wording or passwords copied)
- Page `bandit10` (9 → 10): the password is one of the few human-readable strings in data.txt, preceded by several equals signs.
- Page `bandit11` (10 → 11): data.txt contains base64-encoded data.
- Page `bandit12` (11 → 12): data.txt has its letters rotated by 13 positions.
- Page `bandit13` (12 → 13): data.txt is a hexdump of a file that was compressed repeatedly; work in a mktemp -d directory under /tmp.
- Page `bandit14` (13 → 14): the next password is in a file only the next user can read; you get a private SSH key for that user, and a hint file in the home.
- Page `bandit15` (14 → 15): submit the current password to port 30000 on localhost to get the next one.
- Page `bandit16` (15 → 16): the same on port 30001, using SSL/TLS; the page warns about the DONE, RENEGOTIATING and KEYUPDATE messages of s_client.
- Page `bandit17` (16 → 17): one port in 31000-32000 gives the next credentials when sent the current password; find which ports listen, which speak TLS; the others echo.

**Local implementation**
- Levels 9–12 are single files in the home (owner next user, group this user, 0640). Levels 10–12 do not contain the next code in clear text, so the "readable copies" test expects zero verbatim copies.
- Levels 13 and 16 use a real key against the real sshd. The public key is installed in `/etc/ssh/ladder_keys/<user>` (root-owned, not editable by a learner). The terminal itself is the normal `rungNN` terminal; the key is the puzzle step, not the entry.
- Levels 14–16 use `portsvc.py` run as `ladsvc` (UID 11800). The agent waits until the ports answer before provisioning returns, so the first command cannot race the start-up.
- `ssh` first-connection question, `known_hosts`, `UNPROTECTED PRIVATE KEY FILE` and `s_client` quirks are real behaviour of the installed tools, not text written by this project.

**Known differences**
- The official page for 13 → 14 says a hint file is in the home directory. There is none here: the app has three revealable hints.
- The official host serves SSH on a non-standard port (see the level 0 page). This lab uses the standard port 22 on its loopback address, reachable only from inside the lab.
- Official 15 → 16 and 16 → 17 do not state how many ports or which are TLS beyond the text above. The counts here (5 listeners, 2 TLS) are my design.
- `nmap -sV` takes about a minute and a half against the five listeners (measured: 95 s). That is the tool's own probing behaviour against these services.

## Batch 3 detail: 17 → 18 … 24 → 25 (L17–L24)

**Official facts read 2026-12-11** (own-word summaries; no official wording or passwords copied)
- Page `bandit18` (17 → 18): two files in the home differ in exactly one line; that line holds the password.
- Page `bandit19` (18 → 19): the account's `.bashrc` was modified so that logging in with ssh logs you out at once.
- Page `bandit20` (19 → 20): a setuid helper runs a command as the next user; the helper's own file mode shows how it works.
- Page `bandit21` (20 → 21): a setuid program connects to a localhost port you choose, reads one line, compares it with the current password, and sends the next password if they match. The page suggests running your own listener in the background or in a second session.
- Pages `bandit22`, `bandit23`, `bandit24` (21 → 22, 22 → 23, 23 → 24): the first two are cron jobs; read the job and its script. The third makes you write a script that a cron job will run for you, and the job removes it afterwards.
- Page `bandit25` (24 → 25): a daemon on a local port expects the current password and a four-digit pin on one line; there is no way around trying all pins, and one connection is enough.

**Local implementation**
- Level 18's terminal is the account `bench` (UID 11500), a normal learner-side account of the lab with no special rights, so the real `ssh rung18@localhost` login is the puzzle. The page shows the earned password for rung18 (it is the code the learner found at level 17), because the learner must type it to ssh. It is shown only on level 18, never earlier. `bench` is cleaned at every provisioning of this level (home, `/tmp`, `/var/tmp`, `/dev/shm`).
- The startup-file puzzle uses a real file: `~rung18/.bashrc` is the Ubuntu skeleton file plus two appended lines. Ubuntu's sshd runs a non-interactive remote command through the user's shell, which reads `.bashrc`, but the skeleton returns early when the shell is not interactive, so the appended lines are not reached. This is the real behaviour of the installed tools, checked by the test suite.
- Levels 19 and 20 use two small C programs, compiled in a build stage of the lab image and kept root-owned under `/opt/ladder/bin`; provisioning copies each into the level's home with mode 4750. Setuid really works: the home is on the image overlay file system, there is no `nosuid` mount, and the lab runs with `no-new-privileges` off.
- Level 20 lists two terminals (`target` and `second`), both logins as rung20, in two different shell processes.
- Levels 21–23 use the real `cron` daemon of the lab, started by the agent. Level 23's job runs only files owned by rung23, with a 60 s limit, and always deletes them.
- Level 24's service is `portsvc.py` kind `pin`; after a correct line it half-closes the connection and drains what the client is still sending, so the reply is not lost to a TCP reset when the client streams thousands of tries.

**Known differences**
- Official level 18 → 19 happens on a remote host; here the learner starts on the workbench terminal and uses ssh to the loopback address of the same lab.
- The official hint files and exact list of tools differ; this project has three revealable hints instead.
- Cron timing: official jobs run each minute; so do these. Level 21 and 22 results exist from the first second (job run once at provisioning); level 23 needs up to about a minute.
- Pin and ports are random per instance (30002 is fixed).

