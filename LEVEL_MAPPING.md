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
| 1 → 2 | L01 | bandit2 | not-yet-read | todo (B) | |
| 2 → 3 | L02 | bandit3 | not-yet-read | todo (B) | |
| 3 → 4 | L03 | bandit4 | not-yet-read | todo (B) | |
| 4 → 5 | L04 | bandit5 | not-yet-read | todo (B) | |
| 5 → 6 | L05 | bandit6 | not-yet-read | todo (B) | |
| 6 → 7 | L06 | bandit7 | not-yet-read | todo (B) | |
| 7 → 8 | L07 | bandit8 | not-yet-read | todo (B) | |
| 8 → 9 | L08 | bandit9 | not-yet-read | todo (B) | |
| 9 → 10 | L09 | bandit10 | not-yet-read | todo (B) | |
| 10 → 11 | L10 | bandit11 | not-yet-read | todo (B) | |
| 11 → 12 | L11 | bandit12 | not-yet-read | todo (B) | |
| 12 → 13 | L12 | bandit13 | not-yet-read | todo (B) | |
| 13 → 14 | L13 | bandit14 | not-yet-read | todo (B) | needs real sshd + workbench client |
| 14 → 15 | L14 | bandit15 | not-yet-read | todo (B) | |
| 15 → 16 | L15 | bandit16 | not-yet-read | todo (B) | |
| 16 → 17 | L16 | bandit17 | not-yet-read | todo (B) | |
| 17 → 18 | L17 | bandit18 | not-yet-read | todo (B) | |
| 18 → 19 | L18 | bandit19 | not-yet-read | todo (B) | shell startup file; real login shell |
| 19 → 20 | L19 | bandit20 | not-yet-read | todo (B) | setuid helper |
| 20 → 21 | L20 | bandit21 | not-yet-read | todo (B) | two panes |
| 21 → 22 | L21 | bandit22 | not-yet-read | todo (B) | cron |
| 22 → 23 | L22 | bandit23 | not-yet-read | todo (B) | cron |
| 23 → 24 | L23 | bandit24 | not-yet-read | todo (B) | cron |
| 24 → 25 | L24 | bandit25 | not-yet-read | todo (B) | |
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
