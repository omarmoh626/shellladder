#!/bin/sh
# Runs INSIDE a throw-away container that sees only the volumes (data and work, read-only), no network, no host folder.
# Started by scripts/backup.sh and scripts/backup.bat. Writes /tmp/b.tar.gz; the caller copies it out with `docker cp`.
set -e
if [ "$WITH_BACKUPS" = 1 ]; then EXCL=""; PRUNE=""; else EXCL="--exclude=data/backups"; PRUNE="-path /data/backups -prune -o"; fi
{
  echo "ShellLadder backup"
  echo "created: $(date -u +%FT%TZ)"
  echo "format: 1"
  echo "files in data: $(find /data $PRUNE -type f -print | wc -l)   files in work: $(find /work -type f | wc -l)"
  ( cd / && sha256sum data/ladder.db data/master.key )
} > /tmp/MANIFEST.txt
tar -cf /tmp/b.tar --numeric-owner $EXCL -C / data work
tar -rf /tmp/b.tar -C /tmp MANIFEST.txt
gzip -9 /tmp/b.tar
