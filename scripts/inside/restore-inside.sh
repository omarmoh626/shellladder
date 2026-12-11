#!/bin/sh
# Runs INSIDE a throw-away container that sees only the volumes (data and work, read-write), no network, no host folder.
# Started by scripts/restore.sh and scripts/restore.bat after the caller copied the archive to /tmp/restore.tar.gz.
set -e
find /data /work -mindepth 1 -delete
tar -xzf /tmp/restore.tar.gz -C / --numeric-owner -p --no-overwrite-dir data work
