#!/usr/bin/env bash
# Stops ShellLadder. Your progress is kept (it lives in a Docker volume). Use scripts/start.sh to start again.
cd "$(dirname "$0")/.." || exit 1
docker compose down
