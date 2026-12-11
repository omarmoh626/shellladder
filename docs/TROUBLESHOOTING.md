# Troubleshooting

Run `scripts\status.bat` first (or `docker compose ps` and `docker compose logs --tail 30 app lab`).

| Symptom | Likely cause | What to do |
|---|---|---|
| `start.bat`: "Docker is not running" | Docker Desktop is closed or still starting | Open Docker Desktop, wait for *Engine running*, run again |
| Docker Desktop will not start | WSL 2 / virtualization off | Run `scripts\preflight.ps1`. Enable virtualization in BIOS/UEFI; `wsl --update` |
| Build fails with certificate errors | Antivirus or corporate proxy inspects TLS | Export its CA to a file, then `set EXTRA_CA_FILE=C:\path\ca.crt` and `docker compose -f docker-compose.yml -f docker-compose.build-ca.yml build` |
| Build fails at `apt-get` / `npm ci` | No internet during build, or Docker has no DNS | Check the connection; Docker Desktop → Settings → Resources → Network |
| `http://localhost:8470/` refuses | App not up, or port changed | `scripts\status.bat`; check `.env` `LADDER_PORT` |
| "Unexpected Host header" | You opened the page by a LAN IP or a name | Use `http://localhost:8470/` or `http://127.0.0.1:8470/` (this is a deliberate protection) |
| Port already in use | Another program on 8470 | Set `LADDER_PORT=8471` in `.env`, run `scripts\restart.bat` |
| Page says *Lab not answering* or health shows an **infrastructure** problem | Lab container stopped or crashed | `docker compose logs lab`; `scripts\repair.bat` |
| Terminal banner "Disconnected… Your shell keeps running" | App restarted or network blip | It reconnects by itself; or press *Reconnect* |
| Banner "A new shell was started" | The lab restarted or you reset the level | Expected. Running programs from the old shell are gone |
| Health says **changed** for a file | You edited, deleted or created things the level tracks | Fine if intended. *Reset this level* restores the start state |
| Health says **PROBLEM** under an *Expected restriction* | A protection that should block you does not | A lab fault: please report it with the health text |
| Pager or editor looks wrong after resizing | Terminal size not refreshed | Press `Ctrl+L`; or toggle the Height control |
| `\r` errors in scripts you copy in | Windows line endings | Save as LF; in Git use `core.autocrlf=input` |

## Resetting

- One level: **Reset this level** (progress kept).
- Whole game: *Settings and tools → Reset all progress* (an automatic backup of the database is made first; credentials change; `/work` kept). To keep a copy of your progress and `/work` files that you can restore later, run `scripts\backup.bat` first; see `docs/BACKUP.md`.
- Nuclear: `scripts\wipe-everything.bat` (deletes volumes).

## Logs and backups

`docker compose logs lab` is the agent log (no secrets are logged). Progress backups are in the `data` volume under `/data/backups`:

```bash
docker compose exec app ls -l /data/backups
```
