# Smart Energy Monitoring & Fault Detection System
[![CI](https://github.com/dhurka3782/BatteryTwin_AI/actions/workflows/ci.yml/badge.svg)](https://github.com/dhurka3782/BatteryTwin_AI/actions/workflows/ci.yml)

ESP32 (C++) → MQTT → Python FastAPI → React dashboard. Simulation only (Wokwi).

![Live demo](docs/demo.gif)

[Full-quality video (28 s)](docs/demo.mp4) · [Fault state screenshot](docs/shot-fault-toast.png)
See [TODO.md](TODO.md) for progress and [learn/index.html](learn/index.html) for study notes.

## Prerequisites
VS Code with the **PlatformIO** and **Wokwi** extensions (Wokwi needs a free community license), Python 3.10+, Node.js with **pnpm**.

## No Wokwi? Use the fake device
With the backend and frontend running, start `cd backend; venv\Scripts\python simulate.py`. It publishes fake readings (with a short FAULT every minute) to the same MQTT topic. Don't run it together with Wokwi.

## Dashboard features
Live gauge + trend (1 min / 5 min / 1 h), fault log (click to highlight on the chart), cost and kWh-per-hour, editable fault limits (sent to the ESP32), light/dark theme, pause/freeze, CSV export, fault toast/sound/notification, offline banners, installable PWA. Lighthouse (local build): accessibility 100, best practices 100, performance 91-100, SEO 91.

![Dashboard](docs/dashboard.png)

## Docker (one command)
```
docker compose up --build                 # Mosquitto + backend + dashboard -> http://localhost:5173
docker compose --profile sim up --build   # same, plus the fake device
```
Environment variables are listed in [.env.example](.env.example): `API_KEY`, `TELEGRAM_*` alerts, `DEMO_MODE=1`, `CORS_ORIGINS`.

## Run everything (3 terminals, PowerShell, from the repo root)
Start in this order. Keep all three running.

**1. Firmware / simulator**
```
pio run
```
Then F1 -> **Wokwi: Start Simulator**. The Serial log should show `MQTT connected` and a JSON line every 2 s. Keep the simulator tab visible: Wokwi pauses when its tab is hidden.

**2. Backend** (first time: create the venv and install)
```
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```
Check: http://localhost:8000/api/latest shows real data (not `WAITING`), API docs at http://localhost:8000/docs. Set the `MQTT_TOPIC` env var if you changed the topic in `firmware/main.cpp`.

**3. Frontend**
```
cd frontend
pnpm install
pnpm dev
```
Open http://localhost:5173. The badge should say Connected and the cards update live.

## Try the fault detection
Click a potentiometer in Wokwi and drag its slider.

| Pot | Maps to | FAULT when |
|---|---|---|
| Voltage (GPIO 34) | 180 to 260 V | below 25 % (< 200 V) or above 87.5 % (> 250 V) |
| Current (GPIO 35) | 0 to 8 A | above 62.5 % (> 5 A) |

The on-board LED (GPIO 2) lights on FAULT and the dashboard banner turns red.

## Options
- **History persists:** readings are saved in `backend/energy.db` (SQLite, git-ignored), so the last 100 reload after a backend restart. Change the file with `DB_PATH`.
- **Other backend host:** copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_HOST`.
- **Private MQTT broker (optional):** `docker compose up -d` starts Mosquitto on port 1883 (`broker/mosquitto.conf`). Run the backend with `MQTT_HOST=localhost`. The Wokwi simulator cannot reach `localhost` without the Wokwi private gateway (paid), so the simulator keeps using the public broker; use the private one with real hardware.

## Troubleshooting
- `/api/latest` says `WAITING`: simulator is stopped or paused, or the topic differs between firmware and backend.
- Readings change without touching the pots: SIG wires not connected. In `diagram.json` the pins must be `esp:D34` / `esp:D35`.
- Dashboard says "No new data": same as the first case, bring the simulator tab to the front.

## Dashboard
![dashboard](docs/dashboard.png)

## Architecture
![data flow](learn/img/dataflow.svg)

## MQTT payload (topic `energy-monitor/yuv-968402/telemetry`)
```json
{"voltage": 230.0, "current": 3.0, "power": 690.0,
 "energy_kwh": 0.0001, "status": "NORMAL", "uptime_ms": 2000}
```
Fault if voltage < 200 V or > 250 V, or current > 5 A.

## API
| Endpoint | What |
|---|---|
| `GET /health` | liveness + MQTT state (no auth) |
| `GET /api/latest`, `/api/status` | newest reading; online/offline |
| `GET /api/history?from=&to=&limit=` | readings from SQLite (no params = last 100 in memory) |
| `GET /api/stats`, `/api/faults` | min/max/avg, kWh, cost, fault events |
| `GET /api/export.csv` | CSV download |
| `GET/POST /api/limits` | read / change fault limits (sent to the ESP32 over MQTT) |
| `WS /ws/live` | live readings (+ `online`, `warning`) |

Extra settings: `TARIFF_PER_KWH`, `CURRENCY`, `OFFLINE_AFTER_S`, `MAX_ROWS`, `LOG_LEVEL` (see [.env.example](.env.example)). Lint: `cd backend; ruff check .`

## Tests
```
cd backend
pip install -r requirements-dev.txt
venv\Scripts\python test_backend.py
cd ../frontend; pnpm test
```
Manual scenarios: [docs/testing.md](docs/testing.md).

## Roadmap
- Next: split `backend/main.py` (one ~470-line file) into modules/routers: `settings`, `mqtt`, `storage` (SQLite), `routes`, `ws`, so each part can be tested on its own.
- Multi-device support (topic per device, `device` column, `?device=`).
- Run on real ESP32 hardware with a private broker.

## Disclaimer
Simulation only. Power is DC (P = V x I), not a real AC energy meter. The public HiveMQ broker is readable by anyone, so keep the topic unique and send no sensitive data.
