#!/usr/bin/env bash
# ShellLadder acceptance runner, Milestone A.
# Uses its OWN compose project ("shellladder-test") and port, so your real progress is never touched.
# Needs: bash, docker + compose. Optional: node + playwright for the browser test (skipped, and reported as skipped, otherwise).
#   tests/run.sh                # everything
#   SKIP_BROWSER=1 tests/run.sh
# Sandbox/corporate TLS inspection: EXTRA_CA_FILE=/path/ca-bundle.crt BUILD_ARGS="--build-arg HTTPS_PROXY= --build-arg https_proxy=" tests/run.sh
set -u
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME=shellladder-test
export LADDER_PORT="${TEST_PORT:-18470}"
FILES=(-f docker-compose.yml -f docker-compose.test.yml)
[ -n "${EXTRA_CA_FILE:-}" ] && FILES+=(-f docker-compose.build-ca.yml)
DC() { docker compose "${FILES[@]}" "$@"; }
mkdir -p test-results
LOG="test-results/run-$(date +%Y%m%d-%H%M%S).log"
exec > >(tee "$LOG") 2>&1

PASS=0; FAIL=0; FAILED=(); SKIPPED=()
chk() { local name=$1; shift; if "$@" >/dev/null 2>&1; then PASS=$((PASS+1)); echo "  PASS  $name"; else FAIL=$((FAIL+1)); FAILED+=("$name"); echo "  FAIL  $name"; fi; }
suite() { # suite <file-without-ext> [args...]
  local f=$1; shift; echo "== $f $*"
  local out rc p q
  out=$(DC exec -T app node "/tests/$f.mjs" "$@" 2>&1); rc=$?
  echo "$out"
  p=$(grep -c '^  PASS' <<<"$out"); q=$(grep -c '^  FAIL' <<<"$out")
  PASS=$((PASS+p)); FAIL=$((FAIL+q))
  if [ $q -gt 0 ]; then FAILED+=("$f: $q failing"); fi
  if [ $rc -ne 0 ] && [ $q -eq 0 ]; then FAIL=$((FAIL+1)); FAILED+=("$f crashed (exit $rc)"); fi
}
call() { DC exec -T app node /tests/call.mjs "$@"; }
node_snapshot() { DC exec -T app node /tests/persist.mjs 2>/dev/null | tail -n 1; }
wait_ready() {
  local i
  for i in $(seq 1 120); do
    if curl -fsS -m 2 "http://127.0.0.1:$LADDER_PORT/healthz" >/dev/null 2>&1 \
       && [ "$(docker inspect -f '{{.State.Health.Status}}' "$(DC ps -q lab)" 2>/dev/null)" = healthy ]; then
      sleep 4; return 0   # give the app one sync cycle to provision after a lab restart
    fi
    sleep 1
  done
  return 1
}
json_get() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const o=JSON.parse(s);console.log(o[process.argv[1]])})" "$1"; }

echo "ShellLadder acceptance run, $(date -u +%FT%TZ)"
echo "host: $(uname -sr), docker $(docker version -f '{{.Server.Version}}' 2>/dev/null), compose $(docker compose version --short 2>/dev/null), project=$COMPOSE_PROJECT_NAME port=$LADDER_PORT"

echo; echo "== 0. clean build and start"
DC down -v --remove-orphans >/dev/null 2>&1
# shellcheck disable=SC2086
if ! DC build ${BUILD_ARGS:-} >test-results/build.log 2>&1; then echo "BUILD FAILED, see test-results/build.log"; tail -n 20 test-results/build.log; exit 2; fi
DC up -d >/dev/null 2>&1
chk "stack becomes ready (app healthy, lab healthy)" wait_ready
APP=$(DC ps -q app); LAB=$(DC ps -q lab)

echo; echo "== 1. isolation and configuration (docker inspect, outcome based)"
for c in "$APP" "$LAB"; do n=$(docker inspect -f '{{.Name}}' "$c"); n=${n#/}
  chk "$n is not privileged" test "$(docker inspect -f '{{.HostConfig.Privileged}}' "$c")" = false
  chk "$n does not use host networking" test "$(docker inspect -f '{{.HostConfig.NetworkMode}}' "$c")" != host
  chk "$n has no Docker socket mounted" bash -c "! docker inspect -f '{{range .Mounts}}{{.Source}} {{.Destination}}{{\"\\n\"}}{{end}}' $c | grep -q docker.sock"
  chk "$n drops all capabilities first" bash -c "docker inspect -f '{{.HostConfig.CapDrop}}' $c | grep -q ALL"
  chk "$n adds no dangerous capability" bash -c "! docker inspect -f '{{.HostConfig.CapAdd}}' $c | grep -E 'SYS_ADMIN|NET_ADMIN|NET_RAW|SYS_PTRACE|SYS_MODULE|DAC_READ_SEARCH'"
done
chk "lab has no bind mounts of host folders" test -z "$(docker inspect -f '{{range .Mounts}}{{if eq .Type "bind"}}x{{end}}{{end}}' "$LAB")"
chk "app has only the read-only test mount (test overlay) and no other host folder" test "$(docker inspect -f '{{range .Mounts}}{{if eq .Type "bind"}}{{.Destination}} {{end}}{{end}}' "$APP")" = "/tests "
chk "shipped compose file declares no bind mounts, no privileged, no host network, no socket" node -e "
const {execSync}=require('child_process');
const cfg=JSON.parse(execSync('docker compose -f docker-compose.yml config --format json',{encoding:'utf8'}));
const bad=[];
for(const [n,s] of Object.entries(cfg.services)){
  if(s.privileged) bad.push(n+' privileged'); if(s.network_mode==='host') bad.push(n+' host net'); if(s.pid==='host') bad.push(n+' pid host');
  for(const v of s.volumes||[]) if(v.type!=='volume') bad.push(n+' non-volume mount '+v.source);
  for(const p of s.ports||[]) if(p.host_ip!=='127.0.0.1') bad.push(n+' port not on loopback');
}
if(JSON.stringify(cfg).includes('docker.sock')) bad.push('docker.sock mentioned');
if(bad.length){console.error(bad);process.exit(1)}"
chk "lab is only on the internal network" test "$(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$LAB")" = "${COMPOSE_PROJECT_NAME}_labnet "
chk "that network is internal (no route out)" test "$(docker network inspect "${COMPOSE_PROJECT_NAME}_labnet" -f '{{.Internal}}')" = true
chk "lab publishes no ports" test "$(docker inspect -f '{{json .NetworkSettings.Ports}}' "$LAB")" = "{}"
chk "app port is published on 127.0.0.1 only" bash -c "[ \"\$(docker port $APP | wc -l)\" -ge 1 ] && ! docker port $APP | awk '{print \$3}' | grep -v '^127.0.0.1:' | grep -q . && docker port $APP | grep -q '^8470/tcp -> 127.0.0.1:$LADDER_PORT'"
IP=$(hostname -I 2>/dev/null | awk '{print $1}')
if [ -n "$IP" ]; then chk "app is NOT reachable on the machine's non-loopback address $IP" bash -c "! curl -fsS -m 3 http://$IP:$LADDER_PORT/healthz"; else SKIPPED+=("non-loopback reachability (no IP found)"); fi
chk "lab has no internet route (TCP)" bash -c "! docker exec $LAB python3 -c \"import socket;socket.create_connection(('1.1.1.1',443),timeout=4)\""
chk "lab has no DNS to the outside" bash -c "! docker exec $LAB python3 -c \"import socket;socket.gethostbyname('example.com')\""
chk "lab pids limit 1024" test "$(docker inspect -f '{{.HostConfig.PidsLimit}}' "$LAB")" = 1024
chk "lab memory limit 1 GiB" test "$(docker inspect -f '{{.HostConfig.Memory}}' "$LAB")" = 1073741824
chk "lab cpu limit 2" test "$(docker inspect -f '{{.HostConfig.NanoCpus}}' "$LAB")" = 2000000000
chk "app runs as 11900 with a read-only root fs and no-new-privileges" bash -c "[ \"\$(docker inspect -f '{{.Config.User}}' $APP)\" = 11900:11900 ] && [ \"\$(docker inspect -f '{{.HostConfig.ReadonlyRootfs}}' $APP)\" = true ] && docker inspect -f '{{.HostConfig.SecurityOpt}}' $APP | grep -q no-new-privileges"
chk "lab does NOT set no-new-privileges (setuid levels need it)" bash -c "! docker inspect -f '{{.HostConfig.SecurityOpt}}' $LAB | grep -q no-new-privileges"
chk "lab root fs is not mounted nosuid" bash -c "docker exec $LAB grep ' / ' /proc/mounts | grep -v nosuid"
chk "lab NoNewPrivs is 0" bash -c "docker exec $LAB grep NoNewPrivs /proc/1/status | grep -q '0\$'"
chk "setuid helper lives on the image filesystem with mode 4750 rung01:rung00" bash -c "docker exec $LAB stat -c '%a %U:%G' /opt/ladder-selftest/suid_probe | grep -qx '4750 rung01:rung00'"
chk "app container has no docker binary or socket" bash -c "! docker exec $APP sh -c 'command -v docker || test -e /var/run/docker.sock'"
chk "app container cannot see lab credentials" bash -c "! docker exec $APP test -e /etc/ladder_pass"
chk "master key exists only in the app volume, mode 600, owned 11900" bash -c "docker exec $APP stat -c '%a %u' /data/master.key | grep -qx '600 11900' && ! docker exec $LAB sh -c 'find / -xdev -name master.key 2>/dev/null | grep -q .'"
chk "control dir is root:11900 750, socket 660, token 640" bash -c "[ \"\$(docker exec $LAB stat -c '%a %U:%g' /run/ladder)\" = '750 root:11900' ] && [ \"\$(docker exec $LAB stat -c '%a' /run/ladder/ctl.sock)\" = 660 ] && [ \"\$(docker exec $LAB stat -c '%a' /run/ladder/token)\" = 640 ]"
chk "lab agent and level sources are root-only" bash -c "[ \"\$(docker exec $LAB stat -c '%a %U' /opt/ladder)\" = '700 root' ] && [ \"\$(docker exec $LAB stat -c '%a %U' /var/lib/ladder)\" = '700 root' ]"
chk "learner UIDs are 11000+N and nobody shares 11900" bash -c "[ \"\$(docker exec $LAB id -u rung00)\" = 11000 ] && [ \"\$(docker exec $LAB id -u rung33)\" = 11033 ] && ! docker exec $LAB getent passwd 11900 && ! docker exec $LAB getent group 11900"
chk "another learner UID cannot read rung00's password file (mode 0400, owner rung00)" bash -c "docker exec -u 11001 $LAB cat /etc/ladder_pass/rung00 2>&1 | grep -q 'Permission denied'"
chk "another learner UID cannot enter rung00's home (mode 0750)" bash -c "docker exec -u 11001 $LAB ls /home/rung00 2>&1 | grep -q 'Permission denied'"
chk "learner UID cannot read the lab agent token, socket dir or state dir" bash -c "docker exec -u 11001 $LAB sh -c 'cat /run/ladder/token; ls /var/lib/ladder; ls /opt/ladder' 2>&1 | grep -c 'Permission denied' | grep -qx 3"
chk "lab image carries man pages and the teaching tools" bash -c "docker exec $LAB sh -c 'for c in man ls cat find grep sort uniq strings xxd base64 tar gzip bzip2 file ssh nc openssl git cron diff; do command -v \$c >/dev/null || { echo missing \$c; exit 1; }; done; man -w ls >/dev/null'"

echo; echo "== 2. web layer, level 0, terminal, reset and health (real PTY over WebSocket)"
suite t01_web_security
suite t02_level0
suite t03_terminal
suite t04_reset_health
suite t06_limits_pager

echo; echo "== 3. persistence across restarts and rebuilds"
SNAP_A=$(node_snapshot); echo "snapshot A: $(echo "$SNAP_A" | cut -c1-160)"
chk "snapshot has the code and Level 0 completed" env S="$SNAP_A" node -e "const o=JSON.parse(process.env.S);process.exit(o.code&&o.code.length===32&&o.levels[0].completed?0:1)"
DC exec -T app node /tests/shell.mjs start >/dev/null 2>&1
SHELL_A=$(DC exec -T app node /tests/shell.mjs check 2>/dev/null | tail -n 1); echo "shell before app restart: $SHELL_A"
DC restart app >/dev/null 2>&1; chk "app returns after restart" wait_ready
SNAP_B=$(node_snapshot)
chk "progress and credential identical after an app restart" test "$SNAP_A" = "$SNAP_B"
SHELL_B=$(DC exec -T app node /tests/shell.mjs check 2>/dev/null | tail -n 1)
chk "the learner's running shell survives an app restart (same pid, same variable, created=false)" env A="$SHELL_A" B="$SHELL_B" node -e "const a=JSON.parse(process.env.A),b=JSON.parse(process.env.B);process.exit(a.pid===b.pid&&b.mark==='still-here'&&b.created===false?0:1)"
DC restart lab >/dev/null 2>&1; chk "lab returns after restart" wait_ready
suite t05_infra up
SNAP_C=$(node_snapshot)
chk "progress and credential identical after a lab restart" test "$SNAP_A" = "$SNAP_C"
SHELL_C=$(DC exec -T app node /tests/shell.mjs check 2>/dev/null | tail -n 1)
chk "after a lab restart the old shell is gone (marker variable lost; t05 had already opened the new shell)" env A="$SHELL_A" C="$SHELL_C" node -e "const a=JSON.parse(process.env.A),c=JSON.parse(process.env.C);process.exit(c.mark==='none'&&c.pid!==a.pid?0:1)"
DC stop lab >/dev/null 2>&1
suite t05_infra down
DC start lab >/dev/null 2>&1; chk "lab returns after being stopped" wait_ready
suite t05_infra up

echo "-- rebuild: down (volumes kept) then up --build"
# shellcheck disable=SC2086
DC down >/dev/null 2>&1; DC build ${BUILD_ARGS:-} >/dev/null 2>&1; DC up -d >/dev/null 2>&1
chk "stack returns after down + rebuild + up" wait_ready
APP=$(DC ps -q app); LAB=$(DC ps -q lab)
SNAP_D=$(node_snapshot)
chk "progress and the credential in the real readme are identical after a rebuild" test "$SNAP_A" = "$SNAP_D"
chk "learner work in /work survives a rebuild" bash -c "docker exec $LAB cat /work/rung00/keep.txt | grep -q keep"

echo "-- clean shutdown"
DC exec -T app node --input-type=module -e "import {newClient,openTerm} from '/tests/lib.mjs'; const c=await newClient(); const t=await openTerm(c); await t.run('sleep 500 &'); await t.close(); process.exit(0)" >/dev/null 2>&1
T0=$(date +%s); DC stop lab >/dev/null 2>&1; T1=$(date +%s)
chk "lab stops within 10 seconds with an open shell and a background process" test $((T1-T0)) -le 10
chk "lab exits with status 0 (agent shut down cleanly, not killed)" test "$(docker inspect -f '{{.State.ExitCode}}' "$LAB")" = 0
chk "lab log shows an orderly shutdown" bash -c "docker logs $LAB 2>&1 | tail -n 5 | grep -q bye"
DC start lab >/dev/null 2>&1; chk "lab starts again" wait_ready

echo; echo "== 4. reset-all, fresh instance, and secrets not leaking through process listings"
CODE_BEFORE=$(echo "$SNAP_A" | json_get code)
DC exec -T -u 11001 lab bash -c 'end=$((SECONDS+22)); while [ $SECONDS -lt $end ]; do for p in /proc/[0-9]*; do cat $p/cmdline $p/environ 2>/dev/null | tr "\0" "\n"; done; ps auxww; done > /tmp/snoop.txt' >/dev/null 2>&1 &
SNOOP=$!
sleep 3
RA=$(call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}'); echo "reset-all: $RA"
chk "reset-all with the typed phrase succeeds and names a backup" bash -c "echo '$RA' | grep -q '\"status\":200' && echo '$RA' | grep -q 'pre-reset-all'"
sleep 3; call POST /levels/L00/reset '{"confirm":true}' >/dev/null
wait $SNOOP
NEWOWN=$(docker exec "$LAB" cat /etc/ladder_pass/rung00 | tr -d '\n')
NEWCODE=$(docker exec "$LAB" grep -E '^[A-Za-z0-9]{32}$' /home/rung00/readme | tr -d '\n')
chk "snoop saw real process data (sanity)" bash -c "docker exec $LAB sh -c 'wc -l < /tmp/snoop.txt' | awk '{exit !(\$1>500)}' && docker exec $LAB grep -q labd.py /tmp/snoop.txt"
chk "no password or code appeared in any process argv/environ/ps while provisioning and resetting" bash -c "! docker exec $LAB grep -q -e '$NEWOWN' -e '$NEWCODE' /tmp/snoop.txt"
chk "the new readme code differs from the old one (new instance)" test -n "$NEWCODE" -a "$NEWCODE" != "$CODE_BEFORE"
chk "backup file of the progress database exists" bash -c "docker exec $APP ls /data/backups | grep -q pre-reset-all"
chk "old progress is archived, not deleted" bash -c "docker exec $APP node -e \"const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync('/data/ladder.db',{readOnly:true});process.exit(d.prepare('select count(*) c from archive').get().c>=1?0:1)\""
chk "progress is fresh again after reset-all" bash -c "call() { :; }; docker exec $APP node /tests/call.mjs GET /state | grep -q '\"completed\":false'"
chk "learner files in /work are kept by reset-all" bash -c "docker exec $LAB cat /work/rung00/keep.txt | grep -q keep"
echo "-- replay: the whole level 0 suite on the fresh instance"
suite t02_level0

echo; echo "== 5. real browser"
if [ "${SKIP_BROWSER:-0}" = 1 ]; then SKIPPED+=("browser smoke (SKIP_BROWSER=1)")
elif ! node -e "require('playwright')" >/dev/null 2>&1; then SKIPPED+=("browser smoke (playwright not installed here)"); echo "  SKIP  playwright not installed"
else
  call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 4
  out=$(SHOTS=test-results node tests/browser_smoke.cjs 2>&1); rc=$?
  echo "$out"
  PASS=$((PASS+$(grep -c '^  PASS' <<<"$out"))); q=$(grep -c '^  FAIL' <<<"$out"); FAIL=$((FAIL+q))
  [ $q -gt 0 ] && FAILED+=("browser_smoke: $q failing")
  [ $rc -ne 0 ] && [ $q -eq 0 ] && { FAIL=$((FAIL+1)); FAILED+=("browser_smoke crashed"); }
fi

echo; echo "== 6. original progression: batch 1 (levels 1-8), real mechanics from each level's own user"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 4
suite t10_batch1

echo; echo "== 7. original progression: batch 2 (levels 9-16), services, TLS and real key logins"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 4
suite t11_batch2

echo; echo "== 8. original progression: batch 3 (levels 17-24), diff, logout login, setuid helpers, cron and a pin service"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 4
suite t12_batch3

echo; echo "== 9. shell limit: the oldest detached shell makes room, attached shells stay, reset-all ends old shells"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 4
suite t14_sessions

echo; echo "== 10. original progression: batch 4 (levels 25-33), restricted login shells, Git over ssh with a server hook, the honest ending"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 4
suite t13_batch4

echo; echo "== 11. learning support (milestone C1): modes, paper cards, explain-this-error, retry, record, review, database migration"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 4
suite t15_learning
suite t16_migration
if [ "${SKIP_BROWSER:-0}" = 1 ]; then SKIPPED+=("browser_learning (SKIP_BROWSER=1)")
elif ! node -e "require('playwright')" >/dev/null 2>&1; then SKIPPED+=("browser_learning (playwright not installed here)"); echo "  SKIP  playwright not installed"
else
  echo "== browser_learning"
  call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 5
  out=$(SHOTS=test-results node tests/browser_learning.cjs 2>&1); rc=$?
  echo "$out"
  PASS=$((PASS+$(grep -c '^  PASS' <<<"$out"))); q=$(grep -c '^  FAIL' <<<"$out"); FAIL=$((FAIL+q))
  [ $q -gt 0 ] && FAILED+=("browser_learning: $q failing")
  [ $rc -ne 0 ] && [ $q -eq 0 ] && { FAIL=$((FAIL+1)); FAILED+=("browser_learning crashed"); }
fi

echo; echo "== 12. optional practice exercises (milestone C2): P00-P08 from their own accounts, real tools, a real ssh key login, a TCP callback, a git remote"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 4
suite t17_bridges
suite t19_demos
if [ "${SKIP_BROWSER:-0}" = 1 ]; then SKIPPED+=("browser_missions (SKIP_BROWSER=1)")
elif ! node -e "require('playwright')" >/dev/null 2>&1; then SKIPPED+=("browser_missions (playwright not installed here)"); echo "  SKIP  playwright not installed"
else
  echo "== browser_missions"
  call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 5
  out=$(SHOTS=test-results node tests/browser_missions.cjs 2>&1); rc=$?
  echo "$out"
  PASS=$((PASS+$(grep -c '^  PASS' <<<"$out"))); q=$(grep -c '^  FAIL' <<<"$out"); FAIL=$((FAIL+q))
  [ $q -gt 0 ] && FAILED+=("browser_missions: $q failing")
  [ $rc -ne 0 ] && [ $q -eq 0 ] && { FAIL=$((FAIL+1)); FAILED+=("browser_missions crashed"); }
fi

echo; echo "== 13. variations (milestone C3): V01-V06, three data sets each, real ssh key login, real cron, real setuid, real git"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 4
suite t18_variations
if [ "${SKIP_BROWSER:-0}" = 1 ]; then SKIPPED+=("browser_variations (SKIP_BROWSER=1)")
elif ! node -e "require('playwright')" >/dev/null 2>&1; then SKIPPED+=("browser_variations (playwright not installed here)")
else
  echo "== browser_variations (runs on the state t18 left: every variation open and solved)"
  out=$(SHOTS=test-results node tests/browser_variations.cjs 2>&1); rc=$?
  echo "$out"
  PASS=$((PASS+$(grep -c '^  PASS' <<<"$out"))); q=$(grep -c '^  FAIL' <<<"$out"); FAIL=$((FAIL+q))
  [ $q -gt 0 ] && FAILED+=("browser_variations: $q failing")
  [ $rc -ne 0 ] && [ $q -eq 0 ] && { FAIL=$((FAIL+1)); FAILED+=("browser_variations crashed"); }
fi

echo; echo "== 14. backup and restore (milestone C4): scripts/backup.sh and scripts/restore.sh against the real volumes (Windows .bat files are unrun)"
echo "== t20_backup"
out=$(bash tests/t20_backup.sh 2>&1); rc=$?
echo "$out"
PASS=$((PASS+$(grep -c '^  PASS' <<<"$out"))); q=$(grep -c '^  FAIL' <<<"$out"); FAIL=$((FAIL+q))
[ $q -gt 0 ] && FAILED+=("t20_backup: $q failing")
[ $rc -ne 0 ] && [ $q -eq 0 ] && { FAIL=$((FAIL+1)); FAILED+=("t20_backup crashed (exit $rc)"); }
wait_ready || true

echo; echo "== 15. practical missions (milestone D, batch 1): E01 streams, E02 file names, E04 ACLs, E06 scripting; real sudo, ACLs and the root-owned checker"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 4
suite t21_extra_batch1
if [ "${SKIP_BROWSER:-0}" = 1 ]; then SKIPPED+=("browser_extra (SKIP_BROWSER=1)")
elif ! node -e "require('playwright')" >/dev/null 2>&1; then SKIPPED+=("browser_extra (playwright not installed here)")
else
  echo "== browser_extra (runs on the state t21 left: the four missions open and solved)"
  out=$(SHOTS=test-results node tests/browser_extra.cjs 2>&1); rc=$?
  echo "$out"
  PASS=$((PASS+$(grep -c '^  PASS' <<<"$out"))); q=$(grep -c '^  FAIL' <<<"$out"); FAIL=$((FAIL+q))
  [ $q -gt 0 ] && FAILED+=("browser_extra: $q failing")
  [ $rc -ne 0 ] && [ $q -eq 0 ] && { FAIL=$((FAIL+1)); FAILED+=("browser_extra crashed"); }
fi

echo; echo "== 16. practical missions (milestone D, batch 2): E07 log investigation, E08 processes and sockets, E11 access review in Python, E12 file integrity"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 6
suite t22_extra_batch2

echo; echo "== 17. practical missions (milestone D, batch 3a): E09 DNS, HTTP and TLS, E10 authentication versus authorization"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 6
suite t23_extra_batch3a

echo; echo "== 18. practical missions (milestone D, batch 3b): E03 joiner/mover/leaver and E05 scoped sudo, each with a separate administrator terminal behind the phase gate"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 6
suite t24_extra_batch3b

echo; echo "== 19. original capstone C34 (milestone D, batch 4): a clinic document-service incident; investigation terminal, separate administrator terminal, real cron, real service, real git"
call POST /reset-all '{"confirm":"RESET ALL PROGRESS"}' >/dev/null; sleep 6
suite t25_capstone
if [ "${SKIP_BROWSER:-0}" = 1 ]; then SKIPPED+=("browser_capstone (SKIP_BROWSER=1)")
elif ! node -e "require('playwright')" >/dev/null 2>&1; then SKIPPED+=("browser_capstone (playwright not installed here)")
else
  echo "== browser_capstone (runs on the state t25 left: the capstone solved, its administrator terminal open)"
  out=$(SHOTS=test-results node tests/browser_capstone.cjs 2>&1); rc=$?
  echo "$out"
  PASS=$((PASS+$(grep -c '^  PASS' <<<"$out"))); q=$(grep -c '^  FAIL' <<<"$out"); FAIL=$((FAIL+q))
  [ $q -gt 0 ] && FAILED+=("browser_capstone: $q failing")
  [ $rc -ne 0 ] && [ $q -eq 0 ] && { FAIL=$((FAIL+1)); FAILED+=("browser_capstone crashed"); }
fi

echo; echo "=================================================="
echo "RESULT: $PASS passed, $FAIL failed, ${#SKIPPED[@]} skipped"
for s in "${SKIPPED[@]:-}"; do [ -n "$s" ] && echo "  skipped: $s"; done
for f in "${FAILED[@]:-}"; do [ -n "$f" ] && echo "  FAILED: $f"; done
echo "log: $LOG"
[ $FAIL -eq 0 ]
