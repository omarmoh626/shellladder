#!/usr/bin/env bash
# ShellLadder restore (Linux, WSL, macOS, Git Bash). Replaces your CURRENT progress and /work files with the ones in a file made
# by scripts/backup.sh. Before it changes anything it makes a safety backup of the current state next to the file you gave.
#   scripts/restore.sh FILE.tar.gz [--yes]
# Without --yes it asks you to type RESTORE. Restore only files you made yourself.
set -euo pipefail
cd "$(dirname "$0")/.."
PROJECT=${COMPOSE_PROJECT_NAME:-shellladder}
IMAGE=${SHELLLADDER_IMAGE:-shellladder-app:dev}
FILE=""; YES=0
for a in "$@"; do
  case "$a" in
    --yes) YES=1 ;;
    -h|--help) sed -n 2,6p "$0"; exit 0 ;;
    -*) echo "unknown option: $a" >&2; exit 2 ;;
    *) FILE="$a" ;;
  esac
done
[ -n "$FILE" ] && [ -f "$FILE" ] || { echo "Usage: scripts/restore.sh FILE.tar.gz [--yes]" >&2; exit 2; }

# 1. The file must look like one of ours, and every name in it must stay inside data/ or work/.
names=$(tar -tzf "$FILE" 2>/dev/null) || { echo "Not a readable .tar.gz file. Nothing was changed." >&2; exit 1; }
echo "$names" | grep -qx 'MANIFEST.txt'      || { echo "No MANIFEST.txt inside: this is not a ShellLadder backup. Nothing was changed." >&2; exit 1; }
echo "$names" | grep -qx 'data/ladder.db'    || { echo "No data/ladder.db inside. Nothing was changed." >&2; exit 1; }
echo "$names" | grep -qx 'data/master.key'   || { echo "No data/master.key inside (progress without its secret would not work). Nothing was changed." >&2; exit 1; }
if echo "$names" | grep -Ev '^(MANIFEST\.txt|data(/.*)?|work(/.*)?)$' | grep -q .; then echo "The file holds names outside data/ and work/. Nothing was changed." >&2; exit 1; fi
if echo "$names" | grep -Eq '(^|/)\.\.(/|$)|^/'; then echo "The file holds unsafe paths. Nothing was changed." >&2; exit 1; fi
echo "This backup says:"; tar -xzOf "$FILE" MANIFEST.txt | sed 's/^/  /'

# 2. Confirmation.
if [ "$YES" = 0 ]; then
  echo
  echo "This REPLACES your current progress and your /work files with the ones in $FILE."
  echo "A safety backup of the current state is made first."
  read -r -p "Type RESTORE to continue: " answer
  [ "$answer" = RESTORE ] || { echo "Cancelled. Nothing was changed."; exit 1; }
fi

# 3. Safety backup of the current state (the game stays stopped for the swap).
safety="$(dirname "$FILE")/shellladder-before-restore-$(date +%Y%m%d-%H%M%S).tar.gz"
scripts/backup.sh "$safety" --keep-stopped
cid=""
cleanup() { [ -z "$cid" ] || docker rm -f "$cid" >/dev/null 2>&1 || true; }
finish() { cleanup; echo "Starting the game..."; docker compose up -d >/dev/null; }
trap finish EXIT

# 4. Replace the contents of the two volumes. The throw-away container has no network and no host folder.
cid=$(docker create --user 0 --network none -v "${PROJECT}_data:/data" -v "${PROJECT}_work:/work" --entrypoint sh "$IMAGE" /tmp/inside.sh)
docker cp scripts/inside/restore-inside.sh "$cid:/tmp/inside.sh" >/dev/null
docker cp "$FILE" "$cid:/tmp/restore.tar.gz" >/dev/null
docker start -a "$cid" >/dev/null
echo "Restored from $FILE."
echo "Safety copy of what was there before: $safety"
echo "The lab recreates any level whose data differs from the restored progress within a few seconds; open terminals end."
