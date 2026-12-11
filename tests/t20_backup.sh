#!/usr/bin/env bash
# Milestone C4: backup and restore of local progress and /work files, through the real scripts and the real Docker volumes.
# Stops and starts the test stack (own compose project), so run it on its own or from tests/run.sh.
# Env: COMPOSE_PROJECT_NAME (default shellladder-test), COMPOSE_FILE, LADDER_PORT as in tests/run.sh.
set -u
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-shellladder-test}"
export LADDER_PORT="${LADDER_PORT:-18470}"
if [ -z "${COMPOSE_FILE:-}" ]; then
  export COMPOSE_FILE="docker-compose.yml:docker-compose.test.yml"
  [ -n "${EXTRA_CA_FILE:-}" ] && export COMPOSE_FILE="$COMPOSE_FILE:docker-compose.build-ca.yml"
fi
PASS=0; FAIL=0
ok()  { PASS=$((PASS+1)); echo "  PASS  $*"; }
bad() { FAIL=$((FAIL+1)); echo "  FAIL  $*"; }
expect() { local name=$1; shift; if "$@" >/dev/null 2>&1; then ok "$name"; else bad "$name"; fi; }
expect_fail() { local name=$1; shift; if "$@" >/dev/null 2>&1; then bad "$name"; else ok "$name"; fi; }
DCX() { docker compose exec -T app node "$@"; }
wait_ready() {
  local i
  for i in $(seq 1 120); do
    if curl -fsS -m 2 "http://127.0.0.1:$LADDER_PORT/healthz" >/dev/null 2>&1 \
       && [ "$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q lab)" 2>/dev/null)" = healthy ]; then sleep 10; return 0; fi
    sleep 1
  done; return 1
}
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
echo "t20_backup: scratch folder $W"

echo; echo "Prepare: a game with progress and a learner file"
wait_ready || { bad "the stack is not ready"; exit 1; }
DCX /tests/call.mjs POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 10
P1=$(DCX /tests/t20_prep.mjs 2>/dev/null | tail -n 1)
echo "  state before the backup: $P1"
expect "prepared: levels 0-3 solved, a hint on level 4, a file in /work/rung00" bash -c "echo '$P1' | grep -q '\"completed\":\[\"L00\",\"L01\",\"L02\",\"L03\"\]' && echo '$P1' | grep -q 'keep this note'"

echo; echo "Backup"
scripts/backup.sh "$W/b1.tar.gz" > "$W/backup.out" 2>&1; rc=$?
[ $rc -eq 0 ] && ok "backup.sh finishes" || { bad "backup.sh failed (rc $rc)"; cat "$W/backup.out"; }
expect "the file exists and is private to its owner (mode 600)" test "$(stat -c %a "$W/b1.tar.gz")" = 600
tar -tzf "$W/b1.tar.gz" > "$W/names.txt" 2>/dev/null
expect "it holds the database, the master secret, the work file and a manifest" bash -c "grep -qx data/ladder.db '$W/names.txt' && grep -qx data/master.key '$W/names.txt' && grep -qx work/rung00/keepme.txt '$W/names.txt' && grep -qx MANIFEST.txt '$W/names.txt'"
expect_fail "it does not hold the automatic database backups folder by default" grep -q '^data/backups/.' "$W/names.txt"
expect "the manifest says what it is" bash -c "tar -xzOf '$W/b1.tar.gz' MANIFEST.txt | grep -q 'ShellLadder backup'"
expect "the game was started again (app and lab containers running)" bash -c "[ \"\$(docker compose ps --status running --services | sort | tr '\n' ' ')\" = 'app lab ' ]"
expect_fail "backup.sh refuses to overwrite an existing file" scripts/backup.sh "$W/b1.tar.gz"
wait_ready

echo; echo "Change the game: reset all progress, delete the work file"
DCX /tests/call.mjs POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 10
docker compose exec -T lab rm -f /work/rung00/keepme.txt
expect_fail "the live game no longer matches the backed-up state" DCX /tests/t20_verify.mjs "$P1"

echo; echo "Restore refuses anything that is not a safe ShellLadder backup (and changes nothing)"
expect_fail "a file that does not exist" scripts/restore.sh "$W/nothere.tar.gz" --yes
echo "not an archive" > "$W/garbage.tar.gz"
expect_fail "a file that is not an archive" scripts/restore.sh "$W/garbage.tar.gz" --yes
mkdir -p "$W/evil/data" "$W/evil/work"; echo x > "$W/evil/data/ladder.db"; echo x > "$W/evil/data/master.key"; echo m > "$W/evil/MANIFEST.txt"
tar -czf "$W/noname.tar.gz" -C "$W/evil" MANIFEST.txt data work
echo y > "$W/evil/outside.txt"
tar -czf "$W/outside.tar.gz" -C "$W/evil" MANIFEST.txt data work outside.txt
expect_fail "an archive with a file outside data/ and work/" scripts/restore.sh "$W/outside.tar.gz" --yes
rm -f "$W/evil/data/master.key"; tar -czf "$W/nokey.tar.gz" -C "$W/evil" MANIFEST.txt data work
expect_fail "an archive without the master secret" scripts/restore.sh "$W/nokey.tar.gz" --yes
echo "no" | scripts/restore.sh "$W/b1.tar.gz" > "$W/no.out" 2>&1; rc=$?
[ $rc -ne 0 ] && grep -q "Cancelled" "$W/no.out" && ok "a wrong confirmation cancels" || bad "a wrong confirmation did not cancel (rc $rc)"
wait_ready
expect "after all those refusals the game is exactly as it was before them (still the reset state)" bash -c "docker compose exec -T app node /tests/t20_verify.mjs '$P1' 2>/dev/null | tail -n 1 | grep -q '\"completed\":\[\]'"
expect "no safety backup was made by a refused restore" bash -c "! ls '$W'/shellladder-before-restore-* >/dev/null 2>&1"

echo; echo "Restore the real backup, typing the confirmation word"
echo "RESTORE" | scripts/restore.sh "$W/b1.tar.gz" > "$W/restore.out" 2>&1; rc=$?
[ $rc -eq 0 ] && ok "restore.sh finishes" || { bad "restore.sh failed (rc $rc)"; cat "$W/restore.out"; }
expect "a safety backup of the state before the restore was made next to the file" bash -c "ls '$W'/shellladder-before-restore-*.tar.gz >/dev/null 2>&1"
wait_ready
expect "progress, hints, the level-4 code, the record and the /work file are back, and level 0 is a real login again" DCX /tests/t20_verify.mjs "$P1"

echo; echo "The safety backup is itself restorable (round trip)"
S1=$(ls "$W"/shellladder-before-restore-*.tar.gz | head -n 1)
scripts/restore.sh "$S1" --yes > "$W/restore2.out" 2>&1; rc=$?
[ $rc -eq 0 ] && ok "restoring the safety backup works" || { bad "restoring the safety backup failed (rc $rc)"; cat "$W/restore2.out"; }
wait_ready
expect "that brings back the reset state (no solved levels)" bash -c "docker compose exec -T app node /tests/t20_verify.mjs '$P1' 2>/dev/null | tail -n 1 | grep -q '\"completed\":\[\]'"
scripts/restore.sh "$W/b1.tar.gz" --yes > "$W/restore3.out" 2>&1
wait_ready
expect "and the first backup still restores the original state" DCX /tests/t20_verify.mjs "$P1"

echo; echo "The windows files exist with CRLF line endings, and the in-container scripts use LF (Windows launchers are unrun here)"
expect "backup.bat and restore.bat use CRLF" bash -c "grep -c \$'\\r' scripts/backup.bat | grep -qv '^0\$' && grep -c \$'\\r' scripts/restore.bat | grep -qv '^0\$'"
expect "the scripts that run inside the container use LF" bash -c "! grep -q \$'\\r' scripts/inside/backup-inside.sh scripts/inside/restore-inside.sh"

echo; echo "t20_backup: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
