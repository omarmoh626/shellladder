# Backup and restore

Your progress lives in two Docker volumes on this computer:

| Volume | What is in it |
|---|---|
| `shellladder_data` | the progress database (`ladder.db`), the local master secret (`master.key`) that every game password is derived from, and the automatic database backups (`backups/`) |
| `shellladder_work` | the scratch folders `/work/<user>` that survive level resets and rebuilds |

The level files themselves (the data inside each level's home folder) are not backed up: they are generated again from the master secret and the progress, which is why the secret and the database must always travel together.

## Make a backup

Windows: `scripts\backup.bat` (or `scripts\backup.bat C:\path\my-backup.tar.gz`).
Linux, WSL, macOS, Git Bash: `scripts/backup.sh [FILE.tar.gz]`.

The game is stopped for a few seconds so the database is not copied half-written, and started again when the copy is done. The result is one `.tar.gz` file in the current folder, readable only by you. It holds the master secret, so keep it private and local. By default the automatic database backups folder is left out (`scripts/backup.sh --with-backups` includes it).

How it works: a throw-away container is created from the app image with the two volumes mounted read-only, no network and no host folder. It writes the archive inside itself, and the script copies that one file out with `docker cp`. Nothing is mounted from your computer into any container.

## Restore

Windows: `scripts\restore.bat FILE.tar.gz`. Linux and others: `scripts/restore.sh FILE.tar.gz` (add `--yes` to skip the typed confirmation).

Before anything changes, the script checks that the file is one of ours (a manifest, the database and the secret are inside, and every name stays inside `data/` or `work/`) and asks you to type `RESTORE`. It then makes a **safety backup** of the current state, named `shellladder-before-restore-<date>.tar.gz` next to the file you gave, replaces the two volumes with the contents of the archive, and starts the game. The lab recreates any level whose data differs from the restored progress within a few seconds, and open terminals end. Restore only files you made yourself.

If something looks wrong afterwards, restore the safety backup the same way.

## What is tested

`tests/t20_backup.sh` runs these scripts against the test stack: backup contents and permissions, refusal of a missing file, a non-archive, a file with names outside `data/` and `work/`, an archive without the secret and a wrong confirmation (each leaves the game unchanged), a real restore after "Reset all progress" (solved levels, hint count, the level-4 code, the record and a file in `/work` come back, and the level-0 terminal is a real login again), and restoring the safety backup and then the first backup again. The `.bat` versions are written and use the same in-container scripts (`scripts/inside/`), but they have **not been run on Windows**.
