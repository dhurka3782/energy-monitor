# Docker: clean setup (one command, everything runs)

`docker compose up` starts the whole stack: **Mosquitto (MQTT broker) + FastAPI backend + React dashboard**. No Python, Node or pnpm needed on your machine.

## 1. One-time setup (Windows)
1. Install **Docker Desktop** and open it. Wait until the whale icon says *Engine running*.
2. Check in PowerShell:
   ```powershell
   docker --version
   docker compose version
   ```
3. Go to the repo root (the folder that has `docker-compose.yml`):
   ```powershell
   cd "d:\Development\Projects\Personal\New folder-1\pypro"
   ```

## 2. Run it
Pick one of the two modes.

**A. With the fake device (recommended, no Wokwi needed)**
```powershell
docker compose --profile sim up --build
```
The `simulator` container publishes fake readings (a short FAULT every minute).

**B. Without the fake device**
```powershell
docker compose up --build
```
You get an empty dashboard (WAITING) until something publishes to the broker. Wokwi cannot reach this local broker (it only reaches the internet), so use mode A for demos.

First build takes 2-5 minutes (downloads images, installs packages). Next runs take seconds.

## 3. Open it
| What | URL |
|---|---|
| Dashboard | http://localhost:5173 |
| API docs | http://localhost:8000/docs |
| Health | http://localhost:8000/health |
| MQTT broker | `localhost:1883` |

Status badge should say **Connected** and the cards should start moving in a few seconds.

## 4. Everyday commands
```powershell
docker compose ps                    # what is running
docker compose logs -f backend       # follow backend logs (Ctrl+C to leave)
docker compose logs -f simulator     # see fake readings being published
docker compose stop                  # stop, keep data
docker compose down                  # stop and remove containers (history is kept)
docker compose down -v               # stop and DELETE history (the energy-data volume)
docker compose up --build            # rebuild after changing code
```
Run in the background with `-d`: `docker compose --profile sim up -d --build`.

### After `Ctrl+C` (stopped the foreground run)
`Ctrl+C` only **stops** the containers. They still exist (and keep ports/disk) until you remove them.
1. Check: `docker compose ps -a` (shows `exited`).
2. Clean up: `docker compose down` (removes containers + network, **keeps history**).
3. Next time: `docker compose --profile sim up` (add `--build` only after code changes).
4. Wipe history too: `docker compose down -v`.

Note: `down` needs the same `--profile sim` only if you want the simulator container removed too: `docker compose --profile sim down`.

## 5. Settings (env vars)
Put them in a `.env` file next to `docker-compose.yml` (copy from `.env.example`; never commit `.env`). Compose reads it automatically only for `${VAR}` placeholders, so to pass a variable into a container add it under `environment:` of that service, for example:
```yaml
  backend:
    environment:
      MQTT_HOST: mosquitto
      API_KEY: change-me
      TARIFF_PER_KWH: "30.0"
      CURRENCY: LKR
```
Frontend values (`VITE_API_HOST`, `VITE_API_KEY`) are baked in at **build time**, so rebuild after changing them:
```powershell
docker compose build --build-arg VITE_API_HOST=localhost:8000 frontend
```
Backend only (no broker, fake data inside the API): set `DEMO_MODE: "1"` on `backend`.

## 6. Clean reset (when something is weird)
```powershell
docker compose down -v --remove-orphans
docker compose build --no-cache
docker compose --profile sim up
```

## 7. Troubleshooting
| Problem | Fix |
|---|---|
| `error during connect` / `cannot find the file specified` | Docker Desktop is not running. Open it and wait for *Engine running*. |
| `port is already allocated` (5173 / 8000 / 1883) | Stop the local `pnpm dev` / `uvicorn` / other broker, or change the left side of the port in `docker-compose.yml` (`"5174:80"`). |
| Dashboard says Connected but stays WAITING | No publisher. Use `--profile sim`, and do not run Wokwi and the simulator together. |
| Dashboard cannot reach the API | Frontend was built with a different `VITE_API_HOST`. Rebuild the frontend (section 5). |
| Old data you want gone | `docker compose down -v`. |
| Slow first build | Normal. Later builds use the cache. |

## 8. Verify checklist (tick after your first run)
- [ ] `docker compose ps` shows `mosquitto`, `backend`, `frontend` (and `simulator`) as running
- [ ] http://localhost:8000/health returns OK with MQTT connected
- [ ] http://localhost:5173 shows live numbers and a FAULT within ~1 minute
- [ ] `docker compose down` then `up` again keeps the history (volume works)
