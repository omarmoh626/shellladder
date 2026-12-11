# Testing

```bash
tests/run.sh                 # everything, ~6 minutes after the first build
SKIP_BROWSER=1 tests/run.sh  # without Playwright
```

`run.sh` uses its **own compose project** (`shellladder-test`, port 18470, own volumes). It never touches your real progress. It starts from `down -v`.

Needs: bash (Linux, WSL, Git Bash), Docker + Compose. The browser step also needs Node and Playwright with Chromium; without them it is reported as *skipped*, not passed.

Behind a TLS-inspecting proxy: `EXTRA_CA_FILE=/path/ca.crt BUILD_ARGS="--build-arg HTTPS_PROXY= --build-arg https_proxy=" tests/run.sh`.

## What runs where

| Part | How | Checks |
|---|---|---|
| 1 Isolation/config | `docker inspect`, `docker exec`, `docker compose config` | no privilege, no socket, no host mounts, loopback-only port, internal lab network, caps, limits, perms of control socket/token/state, UID layout, tool and man-page presence |
| `t01_web_security` | inside the app container, raw HTTP and WebSocket | Host/Origin/cookie/CSRF/CSP, no exec routes, no HTML sinks |
| `t02_level0` | real PTY over the WebSocket | solving L00, submissions, hints, hidden solution, access denials, setuid helper |
| `t03_terminal` | real PTY | Ctrl+C, job control, SIGPIPE default, resize, completion, history, UTF-8, man pages, reconnect/eviction/exit |
| `t04_reset_health` | API + PTY | health verdicts, reset scope, state kept |
| `t05_infra` | with the lab stopped and started by `run.sh` | infrastructure failure reporting and self-recovery |
| Section 3 | restarts, rebuild, shutdown timing | persistence of credentials and progress |
| Section 4 | `reset-all` while sampling `/proc` as another UID | no secret in argv/environ/ps; fresh instance; backup + archive; replay of `t02` |
| `browser_smoke.cjs` | Chromium via Playwright | page flows, terminal size controls, copy, whitespace viewer, app restart → reconnect |

Tests check outcomes (what a shell prints, what a file's mode is, what an HTTP status is), not how the code is written.

## Not covered

See `STATUS.md`, section "Not tested / known gaps". Anything needing Windows is unrun.
