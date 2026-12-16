#!/usr/bin/env bash
# ShellLadder: start (builds only on first run) and open the page. For Linux, macOS and WSL. Safe to run again.
cd "$(dirname "$0")/.." || exit 1
if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running. Start Docker (Docker Desktop on macOS/Windows, the docker service on Linux), then run this again."
  exit 1
fi
[ -f .env ] || cp .env.example .env
PORT=$(sed -n 's/^LADDER_PORT=\([0-9]*\).*/\1/p' .env | head -n1); PORT=${PORT:-8470}
BUILD=""
docker image inspect shellladder-app:dev >/dev/null 2>&1 || BUILD="--build"
docker image inspect shellladder-lab:dev >/dev/null 2>&1 || BUILD="--build"
[ -n "$BUILD" ] && echo "First run: building images. This needs internet and takes a few minutes."
docker compose up -d $BUILD || { echo "Build or start failed. Read the lines above, then see docs/TROUBLESHOOTING.md"; exit 1; }
echo "Waiting for the app on http://localhost:$PORT/ ..."
for _ in $(seq 1 60); do
  if curl -fsS -m 2 "http://127.0.0.1:$PORT/healthz" >/dev/null 2>&1; then
    echo "Ready: http://localhost:$PORT/"
    (xdg-open "http://localhost:$PORT/" || open "http://localhost:$PORT/") >/dev/null 2>&1 || true
    exit 0
  fi
  sleep 2
done
echo "The app did not answer in 2 minutes. Run: docker compose ps ; docker compose logs. See docs/TROUBLESHOOTING.md"
exit 1
