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
