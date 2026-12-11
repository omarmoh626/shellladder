# Complete Claude Code prompt — local Bandit learning lab, expanded edition

Copy this entire document into Claude Code, or attach it and ask Claude Code to implement the specification. This is a build request, not a request for a plan only.

## My goal

Build a complete local Linux cybersecurity training game for me. I am Omar, a cybersecurity student with Network+ and Security+. I am learning practical Linux, interested in Identity and Access Management, and want hands-on work I can understand and repeat.

I use Windows 10. I write notes with PEN AND PAPER. Do not build a digital journal or notes editor.

The real OverTheWire Bandit repeatedly rejected my login. I want reliable access to a real lab and a faithful recreation of its progression, enhanced with better explanations, optional practice, retention checks, and practical defensive/IAM exercises.

Use your judgment on routine implementation choices. Investigate the environment first, implement incrementally, and continue through the full scope. Ask only when a genuine blocker or consequential user decision requires it.

## 1. Research baseline and honest numbering

Official source: https://overthewire.org/wargames/bandit/

The reviewed baseline is December 10, 2026:
- Level 0 is onboarding/login.
- Existing challenge transitions run from 0 → 1 through 32 → 33.
- The official 33 → 34 page states that level 34 does not exist.
- Preserve that ending. Add a clearly labeled ORIGINAL capstone as the 34th playable mission; do not call it an existing official Bandit challenge.
- Keep the 12 original extension missions below separate from official numbering.

Read the current official pages and check for changes before implementation. Use original instructional wording, locally generated credentials, and independent branding. Do not copy official passwords or third-party walkthrough prose.

Recreate actual objectives and mechanics, not just topic labels. Several later official pages deliberately omit internal details. Historical firsthand walkthroughs can guide investigation, but are not proof of the current live implementation. Document the source, confidence, and any approximation. Verify technical explanations using official manuals and the installed tools. Do not connect to or operate on the real OverTheWire lab as part of this build.

Maintain a mapping of every official transition, implemented mechanic, prerequisites, tests, and known differences.

### Required level mapping and improvements

The improvements belong around the original puzzle or in a separate variant. They must not silently change the original puzzle's objective.

| Official transition | Documented objective | Proposed improvement |
|---|---|---|
| [0 → 1](https://overthewire.org/wargames/bandit/bandit1.html) | Read the introductory file. | Offer a separate terminal orientation; teach location, paths, and what a prompt means. |
| [1 → 2](https://overthewire.org/wargames/bandit/bandit2.html) | Read a file named with a single dash. | Explain filename operands versus standard input after solving; retry with another awkward name. |
| [2 → 3](https://overthewire.org/wargames/bandit/bandit3.html) | Read a filename containing spaces and leading dashes. | Teach quoting and option parsing as separate issues; preserve the current combined difficulty. |
| [3 → 4](https://overthewire.org/wargames/bandit/bandit4.html) | Locate a hidden file. | Compare hidden, readable, and protected; a hidden filename is not access control. |
| [4 → 5](https://overthewire.org/wargames/bandit/bandit5.html) | Identify readable content among files. | Inspect type before printing; explain recovery from terminal corruption. |
| [5 → 6](https://overthewire.org/wargames/bandit/bandit6.html) | Find a file matching size, readability, and execution constraints. | Break a search into predicates; include a byte-count versus disk-usage reflection. |
| [6 → 7](https://overthewire.org/wargames/bandit/bandit7.html) | Search by ownership, group, and size. | Add an owner/group primer and distinguish useful results from permission errors. |
| [7 → 8](https://overthewire.org/wargames/bandit/bandit8.html) | Locate a value next to a specified word. | Practice selecting evidence from noisy text; offer a changed keyword on retry. |
| [8 → 9](https://overthewire.org/wargames/bandit/bandit9.html) | Find the only line occurring once. | Teach stream order and adjacent duplicates with a small independent example. |
| [9 → 10](https://overthewire.org/wargames/bandit/bandit10.html) | Locate readable strings embedded in binary data. | Separate a string match from proof of context; follow up with a harmless binary artifact. |
| [10 → 11](https://overthewire.org/wargames/bandit/bandit11.html) | Decode Base64 data. | Ask whether encoding protects secrecy; contrast decoding with decryption. |
| [11 → 12](https://overthewire.org/wargames/bandit/bandit12.html) | Reverse a letter rotation. | Practice transformations on unfamiliar data; explain its limited security value. |
| [12 → 13](https://overthewire.org/wargames/bandit/bandit13.html) | Reverse a hex dump and repeatedly unpack data. | Provide optional scratch-directory and file-type practice; reward checking each layer instead of guessing. |
| [13 → 14](https://overthewire.org/wargames/bandit/bandit14.html) | Authenticate using a provided private SSH key. | Keep real key authentication; teach file-mode errors and identity versus authorization. |
| [14 → 15](https://overthewire.org/wargames/bandit/bandit15.html) | Communicate with a local TCP service. | Label the client and service hosts; practice newline framing and interpreting a response. |
| [15 → 16](https://overthewire.org/wargames/bandit/bandit16.html) | Communicate with a TLS service. | Explain transport, certificate trust, and client interactive behavior separately. |
| [16 → 17](https://overthewire.org/wargames/bandit/bandit17.html) | Discover the relevant listening service among candidate ports. | Teach a hypothesis-driven enumeration process and keep decoy services meaningful. |
| [17 → 18](https://overthewire.org/wargames/bandit/bandit18.html) | Identify a changed line between file versions. | Practice interpreting which version contains the new value; bonus configuration-drift scenario. |
| [18 → 19](https://overthewire.org/wargames/bandit/bandit19.html) | Recover information despite a shell startup logout. | Do not auto-open an unrestricted target shell; teach remote commands and startup behavior. |
| [19 → 20](https://overthewire.org/wargames/bandit/bandit20.html) | Use a setuid program to act under a different identity. | Show real versus effective identity after completion; add an optional least-privilege repair task. |
| [20 → 21](https://overthewire.org/wargames/bandit/bandit21.html) | Coordinate a local listener and a connecting setuid program. | Offer two real terminal panes and optional job-control practice; test shutdown and cleanup. |
| [21 → 22](https://overthewire.org/wargames/bandit/bandit22.html) | Inspect a scheduled job and its executed program. | Distinguish a service, configuration file, and command; expose scheduler health without secrets. |
| [22 → 23](https://overthewire.org/wargames/bandit/bandit23.html) | Understand a scheduled shell script. | Provide a separate variable/expansion primer; have the learner predict execution under different users. |
| [23 → 24](https://overthewire.org/wargames/bandit/bandit24.html) | Write a script that interacts with the scheduled-job challenge. | Bridge shebangs, modes, paths, and output redirection; preserve script-removal behavior and a personal work copy. |
| [24 → 25](https://overthewire.org/wargames/bandit/bandit25.html) | Search the specified four-digit space against the local daemon. | Teach loops, zero-padding, output filtering, and connection reuse; add a separate rate-limit defense exercise. |
| [25 → 26](https://overthewire.org/wargames/bandit/bandit26.html) | Investigate and escape a nonstandard login shell. | Use a real PTY and reliable row/column resizing; keep the original entry restriction intact. |
| [26 → 27](https://overthewire.org/wargames/bandit/bandit27.html) | Continue from the recovered shell to obtain the next credential. | Treat this as continuity and privilege reasoning, not an unrelated fresh shell. |
| [27 → 28](https://overthewire.org/wargames/bandit/bandit28.html) | Clone and inspect a Git repository over SSH. | Provide a distinct local lab client so the current official client/server workflow stays meaningful. |
| [28 → 29](https://overthewire.org/wargames/bandit/bandit29.html) | Investigate the next Git repository. | Preserve the established history-inspection mechanic after implementation verification; explain residual secrets. |
| [29 → 30](https://overthewire.org/wargames/bandit/bandit30.html) | Investigate the next Git repository. | Preserve branch/ref inspection after verification; demonstrate local versus remote-tracking refs. |
| [30 → 31](https://overthewire.org/wargames/bandit/bandit31.html) | Investigate the next Git repository. | Preserve tag/object inspection after verification; distinguish tags from branches. |
| [31 → 32](https://overthewire.org/wargames/bandit/bandit32.html) | Complete the final Git repository task. | Preserve the established commit/push and ignore-rule mechanic after verification; use real server-side feedback. |
| [32 → 33](https://overthewire.org/wargames/bandit/bandit33.html) | Solve the final shell-escape task. | Verify the wrapper implementation; teach shell expansion and special parameters accurately. |
| [33 → 34](https://overthewire.org/wargames/bandit/bandit34.html) | The official page says level 34 does not exist. | Keep the official ending honest; add a separately labeled original capstone instead. |

For the later sparse official pages, preserve the established mechanics after verifying your implementation: privilege continuation for 26 → 27; Git cloning, history, branches, tags/objects, and commit/push tasks for 27 → 32; and the command-transforming shell escape for 32 → 33. Clearly distinguish historical observations from facts stated on current official pages.

## 2. Real runtime and uncomplicated startup

Use Docker Linux containers and a browser terminal connected to real PTYs. Commands must operate on actual files, permissions, users, processes, and services.

Choose a small maintainable stack. A frontend terminal library, a modest backend, and a persistent progress store are enough. Do not create a fake terminal, hardcoded command-response engine, or decorative interface with missing challenges.

Preflight checks:
- Actual Windows edition/build and compatible runtime prerequisites.
- Docker/Compose availability and a running Linux container engine.
- WSL/virtualization compatibility where relevant.
- Available memory, disk space, and required localhost ports.
- Actual installed command/tool versions.

If the selected environment cannot run containers, say so precisely. Continue work that can be done there, provide reproducible tests for my machine, and label those tests unrun. Do not claim local Windows compatibility without verification.

Provide one straightforward launch command or Windows launcher, plus stop, restart, repair, and troubleshooting instructions. After initial dependency/image downloads, ordinary play should work offline. Do not require subscriptions, paid APIs, an LLM service, or an external account.

Install required manual pages and tools. Use a consistent Linux distribution and documented versions. Do not assume systemd is running inside an ordinary container.

## 3. Keep lab and host separated

Expose the application only on localhost. Keep intentionally vulnerable services on isolated lab networks; expose an optional SSH endpoint only on localhost if needed.

Do not mount personal folders, the host root, or the Docker socket into challenge-accessible containers. Do not use privileged containers or host networking. Separate trusted orchestration/validation from learner-accessible users, files, and processes.

A trusted host-side launcher may use Docker locally. The learner-facing terminal or web routes must not gain an arbitrary Docker-control API. Apply session protection and WebSocket origin checks to the local web app.

Keep CPU, memory, process count, and lab data growth bounded without breaking exercises. Stop lab processes cleanly on shutdown. Avoid unnecessary internet access from vulnerable services.

Use appropriate users and permissions so normal challenge accounts cannot read all future credentials, validation state, solution scripts, or other learners' privileged data. This is a single-user local project; preventing the owner from deliberately inspecting their own source or Docker volumes is not a realistic security objective.

Some challenges require intentional privilege transitions. Do not blindly apply no_new_privs or nosuid to an exercise that depends on setuid. Verify the exact runtime behavior, narrowly isolate such exercises, and document necessary exceptions. Do not solve a broken setuid exercise by making the whole lab privileged.

## 4. Preserve challenge entry semantics

Ordinary navigation should open the appropriate unlocked environment automatically. I should not copy a password into a new outer SSH connection after every level.

However, do not bypass the actual task:
- Key-authentication challenges must use a real key against a real SSH service.
- Startup/logout challenges must preserve the relevant shell behavior.
- Restricted-shell challenges must start through the intended restriction.
- Give me a separate client/workbench terminal when solving a remote-access puzzle requires it.
- For Git levels, preserve the client-to-repository distinction using a local lab client instead of requiring tools installed on my Windows host.
- Keep credentials already earned available when the next task requires submitting the current password. Never reveal future credentials.

Think through level entry separately from level solving. Opening /bin/bash directly as the target user is not acceptable when obtaining that shell is the challenge.

Use real compiled helpers where needed for setuid mechanics. Test behavior under the selected shell, container settings, tool versions, and PTY.

## 5. Browser interface

Show:
- Current level, objective, and context.
- Clearly labeled workbench/client and target terminals when needed.
- Suggested concepts, documentation, and commands as distinct categories.
- Flag submission or outcome-check controls.
- Progress, hints, solution reveal, retry, reset, and lab-health controls.

Support selection/copy, normal paste, Tab completion, history, Ctrl+C, Ctrl+D, job control, editor/pager interaction, and configurable font size. Provide two terminal panes when coordinating processes is useful.

Use real terminal row/column updates. Provide a general terminal-height control, then reveal its challenge-specific relevance only through appropriate hints. Test pager behavior on both small and large terminal sizes. Do not pre-size a puzzle to reveal its trick.

A disconnect must show a useful reconnect state. Preserve work as appropriate; do not promise shell processes survive a container restart. Reconnection to a running session and restoration after a restart are different behaviors.

Provide a harmless clipboard-test field that makes whitespace visible. Flag submission may explicitly trim surrounding whitespace and tell the learner it did so. Never silently rewrite commands or passwords typed into the real terminal.

Keyboard accessibility and readable contrast matter more than animations.

## 6. Teaching modes and support

Provide two presentation modes using the same actual challenge:
- Guided: optional concept cards, prerequisite practice, and discoverable hints.
- Challenge: minimal objective and no automatically displayed assistance.

Neither mode removes Linux permissions, bypasses the task, or changes correct outcomes.

Add short, skippable prerequisite exercises before the difficult transitions:
- Reading man pages and shell help.
- Streams, pipelines, redirection, and exit status.
- Quoting, filenames, globs, and expansion.
- Scratch directories and identifying archive formats.
- SSH keys and permission errors.
- Background jobs and two-process coordination.
- Reading/writing simple scripts and understanding cron.
- Git working tree, staging, commits, refs, and remotes.

Use unrelated sample data, not a disguised solution to the next challenge.

Provide three hints, revealed individually:
1. A conceptual nudge.
2. A useful observation, documentation section, or tool.
3. A specific approach.

Keep the full solution behind a separate reveal button. Asking for help should not lose progress, impose penalties, or trigger shaming language. Allow research and manuals.

Provide an optional investigation card:
- What am I trying to locate or change?
- What identity, host, and directory am I working under?
- What have I observed?
- What is one plausible explanation?
- What small test would distinguish it?
- What did the output tell me to try next?

After completion or explicit solution reveal, explain:
- Why the approach works.
- Arguments, options, operators, and expansion.
- Which behavior belongs to the shell, command, file format, or service.
- Common mistakes and how to interpret their actual errors.
- Alternative valid approaches and relevant tradeoffs.
- The limited real-world lesson and, where meaningful, a defensive implication.

Do not describe a toy puzzle as a comprehensive production exploit or security control.

An optional “Explain this error” control may show curated explanations based on known messages. Keep the raw output visible. If it cannot determine the cause, say so; do not fabricate a diagnosis from generic “permission denied.”

## 7. Paper reflection, retention, and honest progress

No notes database, journal editor, or note-export feature.

After a level, offer a short card I can copy onto paper:
Goal → Evidence → Command → Why it worked → Mistake → Next test → Defensive lesson.

Give one or two short questions, such as predicting what changes under a different user or with a different input.

Track:
- Completed.
- Hints used.
- Solution revealed.
- Fresh variation completed with or without in-app help.
- Optional self-reported outside assistance.

Do not label one successful flag submission as mastery or infer understanding from command history alone.

Provide a retry with explanations hidden. Keep previously earned progress.

For each major topic group, add at least one generated or curated variation with different data and equivalent difficulty. Do not randomize in ways that destroy intended constraints or introduce ambiguity.

Offer optional review suggestions roughly 1, 3, and 7 days after a solve, when I next open the app. Make these settings adjustable, with no external notifications or scheduling service. This is a practical review feature, not a claim of a scientifically optimal schedule.

Distinguish closed-notes recall from realistic practice where manuals and my notebook are allowed. The goal is choosing and understanding tools, not memorizing every flag.

Provide a disposable practice directory and sample data. After solving, optionally show known pipelines stage by stage on that sample data. Do not pretend to parse arbitrary shell syntax perfectly or execute pasted commands merely to explain them.

## 8. Add 12 original practical missions

Keep these labeled E01–E12 and separate from the official progression. Introduce prerequisites before Python, APIs, or ACL exercises.

Use fictional staff and departments, including Pharmacy, Nursing, and HelpDesk where useful. Use no real credentials, personal data, or patient information.

E01 — Streams and command flow:
Extract specified records, separate error output, preserve input, and explain the pipeline's stages.

E02 — Arguments and filenames:
Handle names containing spaces, leading dashes, and wildcard characters without touching decoy files. Check outcomes, not command spelling.

E03 — Joiner/mover/leaver:
Grant a fictional user appropriate group-based access, change their department, then revoke access. Test affected and unaffected users, including what existing versus new sessions observe. Explain that Linux group practice is not the same as AD/Entra configuration.

E04 — ACL diagnosis:
Diagnose a named-user ACL, an effective mask, or parent-directory traversal problem. Repair the minimal needed access and prove an unrelated account stays denied.

E05 — Scoped administration:
Replace an overly broad local sudo grant with a narrowly defined maintenance operation. Test both permitted and prohibited actions. Do not suggest chmod 777 or unrestricted sudo as universal fixes.

E06 — Reliable shell scripting:
Repair a small report or backup script with quoting, exit-status handling, missing-input checks, and safe repeated execution. Test filenames with spaces and a deliberate failure.

E07 — Authentication-log investigation:
Use synthetic logs to identify a relevant account, host, sequence, and supported conclusion. Require evidence selection and distinguish observation from inference.

E08 — Process and socket troubleshooting:
Locate a service failure or wrong listener, restore the correct lab endpoint, and leave an unrelated healthy service intact.

E09 — DNS, HTTP, and TLS:
Diagnose separate name-resolution, reachability, and certificate/hostname failures against lab services. Validate a correctly verified request rather than teaching verification bypass as the solution.

E10 — Authentication versus authorization:
Use a toy local API with scoped credentials and roles. Distinguish invalid credentials from inadequate permission. Revoke a credential and verify denial while another authorized principal continues to work. Document the chosen revocation model; do not imply every token type behaves the same way.

E11 — Access-review automation:
Write a beginner-friendly Python program that compares synthetic users, memberships, and approved access. Report extra access, missing access, and inactive accounts according to explicit policy. Supply starter material and test unseen synthetic records.

E12 — File integrity:
Compare a hash baseline with current files. Identify changed, added, and removed files; separate authorized changes using supplied change records. Explain that a hash difference alone does not prove malicious activity.

For suitable missions use: investigate → demonstrate → remediate → verify.
Make remediation a separate environment/phase with explicitly provided administrative access. Do not grant the original puzzle account admin access to make repair possible.

## 9. Original final capstone

Build a fictional clinic Linux document-service incident that combines previously taught skills:
- A staff access problem.
- A scheduled-task problem.
- A test credential left in repository history.
- Relevant synthetic authentication or service logs.

Require the learner to find evidence, identify identities and permissions, restore legitimate service, remove unintended access, revoke the exposed test credential, and verify the result.

Use separate investigation and remediation phases. Include tests that unauthorized access fails and intended access succeeds. Disabling all accounts or stopping the service must not pass.

Provide fresh-instance replay and an optional paper incident-summary prompt. Label this as original, not an official Bandit level.

## 10. Reliability, persistence, and health checks

Persist progress, generated credentials, versioned level seeds, and a designated learner work directory. Keep credentials consistent across ordinary restarts and rebuilds.

A level reset restores that level's intended starting state without wiping overall progress or unrelated work. Warn specifically about files/processes within the reset scope. A full reset requires confirmation.

New randomized attempts must use new instance IDs and update all dependent services consistently. Do not regenerate one credential and leave its consumers stale. Preserve historical completion records.

Back up progress before schema/content migrations. Include a small backup/restore mechanism for local progress and learner work.

Health checks must verify prerequisites without solving puzzles or revealing secret paths, credentials, script output, or future answers. Distinguish:
- Infrastructure unavailable.
- Expected challenge restriction.
- Learner-modified state, when verifiable.
- Unknown cause requiring inspection.

Do not auto-repair a purposely vulnerable permission, kill a learner's legitimate listener, or undo their work silently.

For scheduled tasks, verify the scheduler is actually running and document expected wait time. A guided training run-now option, if provided, must preserve the job's user/environment and must not provide a generic privileged command interface.

Use real persistent services where required. Handle EOF, timeouts, reconnects, listener cleanup, and Git push feedback. Keep tool-specific differences visible and documented.

## 11. Technical accuracy checklist

Verify these against official documentation and the actual runtime:
- cat with a dash operand versus a pathname.
- Quoting versus option parsing and glob expansion.
- Filesystem size in bytes versus allocated space.
- File versus directory permissions, ownership, group membership, ACL masks.
- Real/effective UID and how setuid helpers behave under the selected shell.
- stdin/stdout/stderr and pipeline exit behavior.
- Encoding versus encryption versus hashing.
- TCP transport, TLS encryption, certificate trust, and hostname verification.
- Shell startup files and interactive/noninteractive behavior.
- $0 as a special parameter whose value depends on invocation; not a universal absolute shell path.
- Shell versus exported environment variables; uppercase is a convention, not a requirement.
- Git ignore rules do not remove tracked data or history.
- Windows line endings, executable bits, Linux volume ownership, and Git file-mode behavior.

Do not inherit inaccuracies from walkthroughs just because their solutions happen to work.

## 12. Implementation milestones and acceptance tests

Keep the scope complete, but build it in tested stages.

A. Runtime and thin end-to-end slice:
Make startup, one real challenge, validation, progress persistence, reset, and terminal reconnection work.

B. Original progression:
Implement all 33 existing transitions and the honest ending. Test every level from its intended entry context and UID.

C. Learning support:
Add hints, explanations, optional bridge exercises, paper prompts, replay, and topic-group variations.

D. Practical expansion:
Implement all 12 E-missions and the original capstone, with outcome-based tests.

E. Final validation:
Run the complete acceptance suite, packaging checks, and actual Windows/browser smoke tests when the environment permits.

Continue across stages without asking permission after each one. Never describe the whole project as complete after only stage A.

Required tests:
- Every original challenge is solvable through intended mechanics.
- Valid alternatives work where applicable.
- Correct and incorrect submissions are handled properly.
- Normal users cannot read validation secrets or future flags through unintended paths.
- SSH/key and restricted-shell entry are not bypassed by the UI.
- Setuid, scheduler, TLS, network coordination, Git hooks, and terminal resizing behave correctly.
- Reset operations stay within their documented scope.
- Credentials and progress survive restart/rebuild.
- Fresh variants remain solvable across multiple seeds.
- Remediation tests check both denied unauthorized access and successful legitimate access.
- Solutions remain hidden until explicitly requested.
- Background processes, shutdown, and reconnect behavior are correct.
- Learner edits to content shown in the UI cannot inject active HTML/script.
- Local web endpoints cannot launch arbitrary host commands or accept untrusted external origins.

Acceptance checks should validate outcomes, not mirror the implementation or merely assert that files exist. Keep privileged test runners and answer fixtures inaccessible to challenge accounts.

Maintain a status file with implemented, tested-passed, tested-failed, untested, and blocked states. Record meaningful evidence and limitations. Never claim a test ran when it did not.

## 13. Deliverables

Deliver:
- Complete source code and container configuration.
- Simple Windows launch/stop/restart instructions.
- Actual localhost URL and preflight results.
- Current official-level mapping, sources, confidence notes, and documented differences.
- All original levels, 12 extensions, and original capstone.
- Hints, explanations, bridge exercises, and topic-group replay variations.
- Reset/backup/restore and troubleshooting instructions.
- Acceptance-test runner and honest results.
- Clear limitations and concrete remaining steps for any external blocker.

Keep assets and documentation local for normal offline play. Give the project an original name and acknowledge its inspiration without implying official affiliation.

Start now by checking the environment and updating the level mapping, then build and verify the project. Make the core reliable before polishing optional presentation details.

## Research references for implementation

- Official Bandit index and all linked level pages: https://overthewire.org/wargames/bandit/
- Official missing final level: https://overthewire.org/wargames/bandit/bandit34.html
- Official terminal compatibility note: https://overthewire.org/wargames/bandit/bandit26.html
- Instructor advice on research, notes, and puzzle context: https://www.cs.carleton.edu/faculty/jondich/courses/comps_f24/assignments/01-otw-bandit.html
- First-person learner reports about combining concepts: https://www.reddit.com/r/HowToHack/comments/1sb56jd/overthewire_bandit_how_do_you_improve/
- First-person difficulty/cron discussion: https://www.reddit.com/r/securityCTF/comments/i7xjl3/overthewire_bandit_is_getting_hard_advice_on_how/
- Historical walkthrough style the learner likes: https://mayadevbe.me/posts/overthewire/bandit/level2/
- Git ignore semantics: https://git-scm.com/docs/gitignore
- Bash special parameters: https://www.gnu.org/software/bash/manual/bash.pdf
- Kernel privilege behavior: https://docs.kernel.org/userspace-api/no_new_privs.html
- Current Windows/Docker prerequisites: https://docs.docker.com/desktop/setup/install/windows-install/

Treat community posts as individual experiences, not universal claims. This specification proposes learning improvements; it does not claim measured educational outcomes or complete job readiness.

