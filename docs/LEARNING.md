# Learning support

What the page offers besides the terminal, and what each part does and does not do.

## Guided and Challenge

A switch in *Settings and tools*. It changes what is shown first, never the puzzle.

- **Guided**: the concept, command and documentation lists are shown; hints are one click away.
- **Challenge**: only the objective, where you are, the terminal and the submit box. The study aids are one click away ("Show the study aids"), as are the hints and the solution.

Both modes accept exactly the same code, keep the same Linux permissions, and show the same debrief after you finish. Opening the study aids in Challenge mode is only noted in the event log, without judgement.

## Hints, solution, debrief

Three hints, shown one at a time. The solution has its own button and a confirmation. Asking costs nothing, loses nothing and is never described as failure. After you solve a level or reveal its solution the debrief explains why it works, what each argument does, what the common mistakes print (the debrief's examples were run for real in the test suite) and other ways that also work.

## Paper cards

After a level you can copy a reflection card: Goal, Evidence, Command, Why it worked, Mistake, Next test, Defensive lesson, plus two questions. There is also an investigation card with six questions, available at any time. They are plain text to copy onto paper. The page has no notes editor and keeps nothing you write; there is no export.

## Explain this error

Paste lines from the terminal (up to 4000 characters) and the page looks them up in a table of known messages. It shows what the message means and which checks tell the possible causes apart. It does not store or log what you paste. A message that several different causes can print (a bare "Permission denied", for example) is marked as such and no single cause is named. A message that is not in the table is reported as not recognised; nothing is guessed.

## Retry with the explanations hidden

After a solve you can retry the level in one of two styles. The level is put back to its starting state (same credentials), the study aids, earlier hints, the debrief and the cards stay hidden until you submit the code again. *Closed-notes recall* and *realistic practice* are labels you choose for yourself; neither is enforced. Using hints or the solution during a retry is recorded without judgement. Your earlier solve, hints and times are never overwritten; every retry adds a row to the history.

## The record

*Settings and tools → Your record* lists what happened: solves, hints shown, solution reveals, retries (and how many used no help), and an outside-help flag that only you can set. It says what happened. It is not a measure of what you understand, and the word "mastery" is not used anywhere.

## Review suggestions

When you open the app, levels solved at least 1, 3 and 7 days ago (adjustable, 0–365 days) are offered back once per step. Finishing a retry, or pressing "I looked at it again", marks the steps that were due as done. Nothing is sent anywhere; the list is computed when the page asks for it. They can be switched off. This is a practical reminder, not a claim about an optimal schedule.

## Database versions

Progress lives in SQLite. When a new version of the app needs a different table layout, the database is copied to `/data/backups` (as `…pre-migrate-vN…`) before anything changes. A failed migration is rolled back; a database written by a newer version is refused and left untouched.

## Practice exercises (optional, P00–P08)

Nine small exercises sit in a separate "Practice (optional)" section of the navigation. They are original (not part of the official chain), open from the start, and never unlock or complete a ladder level. Each one prepares for something a later level asks of you. Each runs from its own account (`prac00`…`prac08`) with real tools.

| ID | Skill | Real mechanism |
|----|-------|----------------|
| P00 | A practice area with made-up sample data (log, staff list, words, numbers, an archive). No code. | ordinary files; "Reset this level" restores them |
| P01 | Find options in a manual (`sort` by a numeric column) | real data, real `man` |
| P02 | Standard output, standard error, exit status | `noisy`, a small setuid program that prints 300 lines to stdout and one notice to stderr; the notice is read from a file only the service account can read, so you must run it |
| P03 | Quoting file names with `$`, spaces and a leading dash | four awkwardly named files |
| P04 | A compressed archive with a misleading name, unpacked in a scratch directory | `file`, `mktemp -d`, `tar -C` |
| P05 | An SSH key the client refuses because its mode is too open | a real login against the real sshd as `prac05t` |
| P06 | A listener and a connecting side that must start in the right order (two terminals) | a TCP service on port 30110 that connects back to a port you choose |
| P07 | Reading cron fields to pick the job that matches a time | six real scripts and a schedule file; nothing is scheduled for real |
| P08 | A clone one commit behind its remote: fetch, then read | a real bare repository and a real clone on the same disk |

They use the same tools as the ladder: three hints, a separate solution reveal, a debrief, the paper card, the retry and the record. The codes they ask for are not ladder credentials and are different on every `reset-all`.

Two honest limits. P02's `noisy` is a setuid helper whose purpose is only to print; the code is not hidden from you by cleverness but by file permissions, like in the ladder. P07 does not wait for cron: it teaches reading the schedule; levels 21–23 use the real scheduler.

## Same skill, new data (variations V01–V06)

Six variations repeat a skill from a group of ladder levels, but on data that is generated again each time. They open when you finish the last level of their group, never unlock anything, and never count as a ladder solve. When you have solved one you can press "Give me new data": the files, ports, key and code change, your history of earlier attempts stays in the record, and your hints, solution reveal and wrong-code counter start again for the new data. Doing the same thing three times on three data sets is the point: it shows whether you can choose the right tool, not whether you remember one answer.

| ID | Opens after | Skill (the group of levels it practises) | Real mechanism |
|----|-------------|------------------------------------------|----------------|
| V01 | Level 8 | Find the one file that matches an extension, an exact size and an executable flag at once (levels 1–8) | a tree of 44 files with near-misses on each property; `find` with `-name`, `-size`, `-executable` |
| V02 | Level 12 | Peel layers of base64, gzip, bzip2, xz and tar until text appears (levels 9–12) | a file that is three random layers deep; `file` tells the next step |
| V03 | Level 16 | Log in with a key to a service on a port you must find, then send a password (levels 13–16) | a real sshd login as `var03t` and a real listener on a port that changes with each data set |
| V04 | Level 20 | Use a setuid helper to read what your own identity cannot (levels 17–20) | `var04-do`, a setuid program owned by `var04t`; the folder is mode 750 |
| V05 | Level 23 | Read a cron entry and a script, work out where the job leaves its output (levels 21–23) | a real `cron.d` entry that runs every minute; the output path depends on a phrase in the script |
| V06 | Level 31 | Find a code in a deleted file of a Git history (levels 24–31) | a clone with seven commits, a draft that was added then removed, and a decoy that is still there |

Honest limits. V05 really waits for cron (up to a minute). V01's exactly-one-match rule is checked when the data is generated, so if your search prints two matches, one of your tests is too loose; add the missing property and count the result with `wc -l`.

## Practical missions (E01–E12)

These are original tasks, labelled `E01`–`E12` and kept apart from the official ladder. Each is a short real job in the lab: you change files, scripts or permissions, then run `mission-check` in the same terminal. The checker says which items are right (`ok`) and which are not (`NOT YET`) and prints a confirmation code only when everything holds; you paste that code into the page like any other. Nothing in the page is judged by command spelling; only what is true afterwards counts. `mission-check` never changes your files.

| ID | Opens after | What you do | What is checked |
|----|-------------|-------------|-----------------|
| E01 streams | Level 8 | write `~/out/pipeline.sh INPUT OUTDIR` that keeps the good lines of a feed for one department, sorted, and the reader's complaints apart; run it; describe each stage | outputs on the real feed **and on a feed you have not seen**, input unchanged, one explanation line per stage (a count, not a judgement of your reasoning) |
| E02 file names | Level 5 | sort an inbox whose names have spaces, a leading dash, `*`, `[ ]`, `$`, `;`: approved ones move, rejected ones are deleted, pending stay, look-alikes untouched | only the end state: names, places, content hashes |
| E03 joiner, mover, leaver | Level 19 | one ticket, three people: a joiner gets one team's share, a mover swaps one team for another and keeps a third, a leaver loses everything. First **investigate** (first terminal): the real groups, folders and per-person session logs, a written plan; `mission-check investigate` opens a **second terminal** (a separate administrator account) with one validated tool, `ladm`. There you change the memberships, lock and expire the leaver and end the sessions that still hold old groups; then answer what an existing and a new session see, and how this differs from Active Directory or Entra ID | real group files, a fresh login of each of the eight people tested read and write on all five shares, the leaver locked **and** expired, the mover's and the leaver's old sessions ended, everybody else neither changed, locked, expired nor logged out; the yes/no answers against what Linux really does; the two explanation lines by length and vocabulary |
| E05 a narrower sudo rule | Level 23 | the help desk holds `ALL=(ALL) NOPASSWD: ALL`. Investigate from real `sudo -l -U` extracts, then (second terminal) replace it with the narrowest rule that lets the two operators run `status` and one named maintenance operation as the service account `svc_clinic`, written with its arguments; test what must **not** work | the installed rule is evaluated by the real `sudo -l -U` for every person: the two operations are permitted and really run for the help-desk people (the program records who ran it and as which account); the other operation, `purge-records`, an extra argument, no argument, root, a shell and everyone outside the help desk are refused; nothing was purged; the review lines by length and vocabulary |
| E04 ACLs | Level 19 | one of three faults (a mask that cuts an entry, a folder she cannot search, the right access given to the wrong person) keeps a pharmacist from a log; repair the smallest thing | four fictional people tested for real (read, write); nothing opened to everyone; only the two named entries on the file |
| E06 scripting | Level 23 | repair a backup script: names with spaces, a summary rewritten each run, safe repeats, missing source, wrong argument count, an unreadable file | the checker runs your script on inputs it builds itself, including a file it cannot read |
| E07 auth-log investigation | Level 8 | three invented hosts' sshd/sudo logs with a scanner and a typo as noise: find the account, the outside address, the first success, the failures before it, the second host; copy evidence lines exactly; write observations and inferences apart | every fact against the checker's own record, evidence lines compared with the real log files, only lines about that account and address, a conclusion that says neither more nor less than the logs show; the observation/inference split is a vocabulary check and says so |
| E08 processes and sockets | Level 16 | clinic-queue should answer on 7101 and does not (wrong port in its settings, a bad data path, or a retired program holding the port); clinic-lookup is healthy and must stay as it is | real connections and `/proc`: the listener on 7101 is `python3 ~/svc/queue.py` as you, the settings give the same result after a restart, exactly one queue, the old program is gone, the lookup process is the same PID and start time, the code files are unchanged |
| E09 DNS, HTTP and TLS | Level 16 | three clinic sites do not open, each at a different layer: the name (DNS), the connection (a wrong port, so nothing listens), or the certificate (the name typed is an alias, the certificate only names the real host). Ask the lab's name server (`dig @127.0.0.1 -p 5353`), try the port (`nc -vz`), try the handshake with the clinic CA (`curl --cacert`, `openssl s_client`); write `~/diagnosis.txt` (layer, cause, the evidence line you saw, the endpoint that works) and `~/verified.sh` that checks all three sites **with verification on** | the layer for each ticket, your evidence line against the failure that layer really produces (a wrong-layer line does not count), the working endpoint, a cause in your own words (counted, not understood); `verified.sh` must not turn verification off (`-k`, `--insecure` and similar are refused), and it is run as you after the checker has changed the value each site prints, so a script that only repeats an old answer fails |
| E10 authentication versus authorization | Level 16 | a small token API: probe it with nine requests and record which answer (200, 401 or 403) each gets and why; a contractor's token leaked, so revoke **that** token through the admin token, and explain in `~/revocation.txt` why revoking works here and how a self-contained signed token (a JWT) would behave differently | live requests with the real tokens: the leaked token is refused (401) on every endpoint it worked on, nobody else lost or gained access, exactly one token is revoked and it is the leaked one, the expired token is still just expired; the matrix against the real statuses; the explanation by vocabulary (where the decision is made, when it takes effect, how a signed token differs) and length, which the output says |
| E11 access review in Python | Level 23 | finish `review.py`: compare users, memberships and a written policy; print MISSING, EXTRA, INACTIVE and UNKNOWN lines (sorted, no repeats, edge cases like exactly 60 days) | your program is run on the real data and on a data set it has never seen, and compared with the checker's own implementation; the inputs must be unchanged |
| E12 file integrity | Level 17 | compare a folder with a SHA-256 baseline and change records; report changed, added and removed files and whether a record of the same action covers each; add a caveat | the report against the checker's record of the real differences (a touched-only file and a record for a file that did not change are not findings; a record for a different action does not authorize), the folder, baseline and records unchanged |

Prerequisites are introduced inside the mission, not assumed: E04 has a scratch folder (`/srv/clinic/e04w`) where you try `setfacl` and watch an entry fail until the folder can be searched, then take everything back with `setfacl -b`.

Honest limits. The checks are outcome checks, so a different correct approach passes and a right-looking wrong one does not; but a learner can always read how a check is built (the program is on the machine, though not the code it prints), and the mission is for learning, not a proctored test. E01's stage explanations, E03's "because" and "entra" lines, E05's finding and review lines, E07's observation/inference lines, E09's cause line, E10's revocation note and E12's caveat are checked by counting and vocabulary, not understood by the program: compare yours with the debrief. The fictional staff are not real people, there is no AD or Entra, and ACLs here are local Linux ACLs. E03 and E05 are administrative missions: their second terminal is a separate account that can use **one** tool, `ladm`, which can name only that mission's fictional people and groups and writes sudo rules only from a tiny grammar; it is not root, and the lab never gives root or `sudo ALL` to a learner. In E05 the help-desk accounts have no usable password, so every rule needs `NOPASSWD:`; on a real host that would be a deliberate choice. E09's DNS server, sites and certificates and E10's API are small real programs written for the lab (a real DNS wire format, real TLS, real HTTP), not a copy of any production system: the clinic CA is only for this lab, and `-k` is shown to "work" on purpose, so you see why it hides the fault. The E10 tokens are opaque random strings looked up in a table; real systems also use signed tokens, which the note asks you to compare.

## The original capstone (C34)

The 34th playable mission, **not an official Bandit level** (the official chain ends at level 33, and the page says so). It opens after Level 33 and combines earlier skills in one incident at a fictional clinic: staff cannot save letters, the nightly export stopped, a test credential sits in the repository's history and in the service log from an outside address, and a contractor whose contract ended still reaches letters.

| Phase | Where | What you do | What is checked |
|-------|-------|-------------|-----------------|
| 1 Investigate | terminal A (`cap34`, no administrative rights) | compare `people.csv` with `getent group` and `ls -l`; read `/etc/cron.d` and the scripts; walk the git history for the token (`git log -p -- config/dev.env`; two tokens are in it, only one still works); hash the token the way the service logs it (`printf %s TOKEN | sha256sum`); find the outside address that got status 200; write seven lines in `~/incident.txt` | `mission-check investigate` compares each line with the checker's own record; every decoy (the other contractor, a folder staff can use, the unrelated clean-up job, the retired token, a scanner, an `echo`-made hash) is refused on that line only |
| 2 Remediate | terminal B (`cap34adm`, opens only after phase 1 passes) | one validated tool, `ladm`: take the contractor out of every group, lock and expire the account, repair the folder mode, remove the job that copies letters and empty the outbox, install the export job, revoke only the exposed credential. Every change has an undo | nothing yet: changes are real |
| 3 Verify | either terminal | `mission-check` | real requests and real logins in both directions: the exposed and retired credentials are refused, the legitimate ones work, every person reaches exactly their folders (read and create), the contractor is locked and expired, nobody else is, no job copies letters, the outbox is empty, exactly one export job cron would load runs the export script and writes every letter, the unrelated job is untouched |

Disabling every account, emptying every group, removing every job or revoking every credential does **not** pass; the checker names what stopped working. Replays give a different contractor, key, address and commit. The page offers an optional paper prompt (write the incident summary a manager would want) as a copyable card; it stores nothing you write. Honest limits: the logs are synthetic (only the service's own lines and the export job's own lines are live), and the learner cannot stop the document service (no operation touches it), so the live-request check protects against that only in principle.

## Pipelines, stage by stage (practice area P00)

P00 has an optional block "Pipelines, stage by stage". Pick a question about the sample data (for example "Which addresses asked most often?") and the page shows one known way to answer it, one stage at a time: the stage that was added, a short explanation of what it does, the pipeline so far, and what it printed.

The output is real. When the practice area is set up (and again after "Reset this level"), the lab runs every prefix of six fixed pipelines on the sample files as the `prac00` account, with a time limit, and keeps the first ten lines of each result. The page shows that record. Two consequences, stated plainly: the record shows how the files were when they were set up, so it does not change if you damage the files (use it as a reference to compare with your own attempt); and nothing you type is ever run by the page. It does not parse shell syntax and it cannot explain a pipeline of your own; for an error message from your own command, use "Explain this error".

The six pipelines: addresses by number of requests, status codes by count, people per department, a repeated line, the three largest numbers, the number of entries in an archive. Try your own version in the terminal first, then compare.
