#!/usr/bin/env bash
# ShellLadder preflight for Linux, WSL, macOS and Git Bash. READ-ONLY.
cd "$(dirname "$0")/.." || exit 1
fail=0; warn=0
ok()   { echo "  OK    $*"; }
wr()   { echo "  WARN  $*"; warn=$((warn+1)); }
bad()  { echo "  FAIL  $*"; fail=$((fail+1)); }
PORT=8470; [ -f .env ] && PORT=$(sed -n 's/^LADDER_PORT=\([0-9]*\).*/\1/p' .env | head -n1); PORT=${PORT:-8470}

echo "System"
echo "  $(uname -sr) $(uname -m)"; [ -f /etc/os-release ] && . /etc/os-release && echo "  ${PRETTY_NAME:-}"
mem_kb=$(awk '/MemTotal/ {print $2}' /proc/meminfo 2>/dev/null); [ -n "$mem_kb" ] && { gb=$((mem_kb/1024/1024)); [ "$gb" -ge 4 ] && ok "RAM ${gb} GB" || wr "RAM ${gb} GB (4 GB+ advised)"; }
free_gb=$(df -Pk . | awk 'NR==2 {print int($4/1024/1024)}'); [ "${free_gb:-0}" -ge 10 ] && ok "free disk ${free_gb} GB here" || bad "free disk ${free_gb} GB (need about 5 GB for images)"
echo "  CPUs: $(nproc 2>/dev/null || echo ?)"

echo "Docker"
if ! command -v docker >/dev/null; then bad "docker CLI not found"; else
  ok "$(docker --version)"
  if docker info >/dev/null 2>&1; then
    ok "engine answers: server $(docker info -f '{{.ServerVersion}}'), os=$(docker info -f '{{.OSType}}'), cgroup v$(docker info -f '{{.CgroupVersion}}'), mem $(( $(docker info -f '{{.MemTotal}}')/1024/1024/1024 )) GB"
    [ "$(docker info -f '{{.OSType}}')" = linux ] || bad "not in Linux container mode"
  else bad "engine is not running or not reachable"; fi
  docker compose version >/dev/null 2>&1 && ok "docker compose $(docker compose version --short)" || bad "docker compose plugin missing"
fi

echo "Port $PORT on localhost"
if (exec 3<>/dev/tcp/127.0.0.1/$PORT) 2>/dev/null; then wr "something already listens on $PORT (fine if it is ShellLadder; otherwise set LADDER_PORT in .env)"; else ok "port $PORT looks free"; fi

echo "Tools on this machine (informational; the lab has its own inside the container)"
for t in git node npm curl bash; do if command -v $t >/dev/null; then echo "  $t: $($t --version 2>&1 | head -n1)"; else echo "  $t: not installed"; fi; done
echo; echo "Summary: $fail failure(s), $warn warning(s)"; [ $fail -eq 0 ]
