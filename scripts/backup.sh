#!/usr/bin/env bash
# ShellLadder backup (Linux, WSL, macOS, Git Bash). Copies your progress (the SQLite database and the local master secret)
# and your /work files into ONE .tar.gz file on this computer. Nothing is sent anywhere.
#   scripts/backup.sh [FILE.tar.gz] [--with-backups] [--keep-stopped]
# The game is stopped for a few seconds so the database is not copied half-written, then started again.
# The file contains the master secret that every game password is derived from: keep it private, and restore it only
# together with the progress it came from.
set -euo pipefail
cd "$(dirname "$0")/.."
PROJECT=${COMPOSE_PROJECT_NAME:-shellladder}
IMAGE=${SHELLLADDER_IMAGE:-shellladder-app:dev}
OUT=""; WITH_BACKUPS=0; KEEP_STOPPED=0
for a in "$@"; do
  case "$a" in
    --with-backups) WITH_BACKUPS=1 ;;
    --keep-stopped) KEEP_STOPPED=1 ;;
    -h|--help) sed -n 2,8p "$0"; exit 0 ;;
    -*) echo "unknown option: $a" >&2; exit 2 ;;
    *) OUT="$a" ;;
  esac
done
[ -n "$OUT" ] || OUT="shellladder-backup-$(date +%Y%m%d-%H%M%S).tar.gz"
[ ! -e "$OUT" ] || { echo "Refusing to overwrite $OUT. Pick another name." >&2; exit 1; }
docker volume inspect "${PROJECT}_data" >/dev/null 2>&1 || { echo "No volume ${PROJECT}_data: nothing to back up yet (start the game once first)." >&2; exit 1; }
docker image inspect "$IMAGE" >/dev/null 2>&1 || { echo "Image $IMAGE not found. Start the game once (it builds the image) and retry." >&2; exit 1; }

running=$(docker compose ps --status running --services 2>/dev/null | tr '\n' ' ')
echo "Stopping the game for the copy (it was running: ${running:-nothing})..."
docker compose stop app lab >/dev/null
restart() { if [ "$KEEP_STOPPED" = 0 ] && [ -n "$running" ]; then echo "Starting the game again..."; docker compose start $running >/dev/null; fi; }
cid=""
cleanup() { [ -z "$cid" ] || docker rm -f "$cid" >/dev/null 2>&1 || true; }
trap 'cleanup; restart' EXIT

# A throw-away container that sees only the two volumes (read-only), no network and no host folder.
cid=$(docker create --user 0 --network none -e "WITH_BACKUPS=$WITH_BACKUPS" -v "${PROJECT}_data:/data:ro" -v "${PROJECT}_work:/work:ro" --entrypoint sh "$IMAGE" /tmp/inside.sh)
docker cp scripts/inside/backup-inside.sh "$cid:/tmp/inside.sh" >/dev/null
docker start -a "$cid" >/dev/null
docker cp "$cid:/tmp/b.tar.gz" "$OUT" >/dev/null
chmod 600 "$OUT" 2>/dev/null || true
echo "Backup written: $OUT ($(du -h "$OUT" | cut -f1))"
tar -xzOf "$OUT" MANIFEST.txt | sed 's/^/  /'
echo "Keep this file private: it holds the master secret of your local game."
