# CLAUDE.md — ShellLadder project rules

Full requirements: `SPEC.md` (read it before big changes). This file is the short, non-negotiable list.
Project name: **ShellLadder**. Inspired by OverTheWire Bandit. Not affiliated with it.

## Who and where
- Learner: Omar. Network+/Security+, learning practical Linux and IAM. Pen-and-paper notes.
- Target host: **Windows 10 + Docker Desktop** (Linux containers). Dev sandbox here is Linux: anything needing Windows is labelled **unrun** until run there.

## Non-negotiables
1. **Real runtime.** Real Linux in Docker, browser terminal on a **real PTY**. No fake terminal, no canned command/response engine, no stubbed levels. Commands act on real files, users, permissions, processes, services.
2. **No notes/journal UI.** Pen and paper only. Offer copyable paper cards, never a notes editor or export.
3. **Localhost only.** Publish `127.0.0.1:PORT` only. Check `Host` header and WebSocket `Origin`. Session cookie HttpOnly + SameSite=Strict.
4. **Isolation.** No privileged containers, no host networking, no Docker socket in any container, no host folders mounted. Lab network is `internal: true` (no internet). Trusted control code (agent, app, validation, secrets) is separated from learner UIDs by file permissions and a root-only socket.
5. **Setuid must really work.** Do not set `no-new-privileges`/`nosuid` on lab. Keep setuid helpers on the image overlay fs, not tmpfs/volumes. Never fix setuid by making the lab privileged. Document exceptions.
6. **Preserve entry semantics.** Normal navigation auto-opens the unlocked level terminal. But: key-auth levels use a real key against a real sshd; startup/logout levels keep the real shell behaviour; restricted-shell levels start through the real restriction (passwd shell). Never open `/bin/bash` directly when getting that shell is the puzzle. Spawn the user's passwd-defined login shell (`argv0 = -<shell>`).
7. **Honest numbering.** Official transitions 0→1 … 32→33 are recreated. Official 33→34 page says level 34 does not exist: keep that ending. The 34th playable mission is an ORIGINAL capstone, labelled so. E01–E12 are original, labelled separately.
8. **Original text and secrets.** Own wording. Locally generated credentials (HMAC from a local master secret). Never copy official passwords or walkthrough prose. Never reveal future credentials in UI/API/health output.
9. **Learning rules.** Guided vs Challenge modes change presentation only. 3 individually-revealed hints, separate solution reveal, no penalties or shaming. Do not claim "mastery" from one solve. Explanations must be technically accurate (verify against man pages and the running tools).
10. **Progress is honest and durable.** SQLite in a named volume. Reset-level never wipes overall progress. Reset-all needs confirmation and backs up first. Health checks never solve puzzles or reveal secrets, never auto-repair intentional vulnerabilities.
11. **Honesty about tests.** `STATUS.md` states: `todo`, `implemented`, `tested-passed`, `tested-failed`, `blocked`. Update after every unit of work. Never claim a test ran when it did not. Windows-only checks stay `todo`/unrun until run on Windows.

## Stack (locked)
- Compose: `lab` (Ubuntu 24.04, root agent in Python stdlib, real tools, sshd/cron installed) + `app` (Node 22, Express, `ws`, built-in `node:sqlite`, vendored xterm.js).
- `app` talks to `lab` only through a unix socket on a shared volume (`/run/ladder/ctl.sock`, root:11900 0660, plus token). **Fixed ops only** (hello, provision, reset, scope, health, attach, kill). No "run command as user X" op.
- Learner UIDs 11000+N (`rungNN`), app UID/GID 11900. No lab user is in GID 11900.
- Frontend: vanilla JS + xterm.js (+fit addon) vendored from npm, works offline.

## Working rules
- One milestone at a time (A→E). Stop after the requested milestone and summarize pass/fail.
- Verify official Bandit pages only in small batches right before implementing those levels; log differences in `LEVEL_MAPPING.md`.
- Write `.bat` files with CRLF. Keep `.gitattributes` forcing LF for everything else.
- Tests check outcomes through the real stack (real PTY via WebSocket, real Docker), not implementation details.
