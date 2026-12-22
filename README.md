<div align="center">

# ⚡ Smart Energy Monitor

**Real-time energy monitoring and fault detection, from ESP32 firmware to a live web dashboard.**

[![CI](https://github.com/dhurka3782/energy-monitor/actions/workflows/ci.yml/badge.svg)](https://github.com/dhurka3782/energy-monitor/actions/workflows/ci.yml)
![ESP32](https://img.shields.io/badge/ESP32-C%2B%2B-E7352C?logo=espressif&logoColor=white)
![MQTT](https://img.shields.io/badge/MQTT-660066?logo=mqtt&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

<img src="docs/demo.gif" alt="Live dashboard demo" width="850">

[▶ Full-quality video](docs/demo.mp4) · [Quick start](#-quick-start) · [Architecture](#-architecture) · [API](#-api)

</div>

> **Note:** this is a simulation project. The firmware runs in [Wokwi](https://wokwi.com), and power is DC (`P = V × I`), not a real AC meter.

## ✨ Features

| | |
|---|---|
| 📊 **Live dashboard** | Power gauge and trends (1 min / 5 min / 1 h) over WebSocket |
| 🚨 **Fault detection** | Toast, sound and browser alerts, fault log linked to the chart, optional Telegram |
| 🎛️ **Remote limits** | Edit fault limits in the dashboard; they are pushed to the ESP32 over MQTT |
| 💰 **Cost estimate** | Running cost and kWh per hour |
| 💾 **History** | SQLite storage and CSV export |
| 🌗 **Comfort** | Light/dark theme, pause, offline banners, installable PWA |

## 🧭 Architecture

```mermaid
flowchart LR
    ESP["ESP32 firmware<br/>(C++)"] -- "telemetry (JSON)" --> BROKER(("MQTT broker"))
    BROKER --> API["FastAPI backend<br/>(Python)"]
    API <--> DB[("SQLite")]
    API -- "WebSocket + REST" --> UI["React dashboard"]
    UI -- "new limits" --> API
    API -- "config" --> BROKER
    BROKER --> ESP
```

## 🛠️ Engineering highlights

- **Hysteresis** on fault limits, so the status does not flicker near a threshold
- **Moving-average filter** for noisy ADC readings
- **Non-blocking Wi-Fi/MQTT reconnect**, so the fault LED keeps working when the network drops
- **Validated input**: the backend checks readings before storing them
- **Automated tests**, linting and GitHub Actions CI

## 🚀 Quick start

No hardware needed. With Docker:

```bash
git clone https://github.com/dhurka3782/energy-monitor.git
cd energy-monitor
docker compose --profile sim up --build
```

Open **http://localhost:5173**. The `sim` profile starts a fake device that triggers a short fault every minute.

<details>
<summary><b>Run manually with the Wokwi ESP32 simulator</b></summary>

<br>

**You need:** VS Code with the PlatformIO and Wokwi extensions (free Wokwi license), Python 3.10+, Node.js and pnpm. Commands are PowerShell, from the repo root.

**1. Firmware**

```powershell
pio run
```

Then press `F1` → **Wokwi: Start Simulator**. The serial log should show `MQTT connected`. Keep the simulator tab visible, because Wokwi pauses when it is hidden.

**2. Backend**

```powershell
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

**3. Frontend**

```powershell
cd frontend
pnpm install
pnpm dev
```

**No Wokwi?** Skip step 1 and run `venv\Scripts\python simulate.py` in `backend/`. Do not run both at once.

</details>

## 🧪 Try a fault

In Wokwi, click a potentiometer and drag its slider.

| Input | Range | Default fault condition |
|---|---|---|
| Voltage (GPIO 34) | 180 to 260 V | below 200 V or above 250 V |
| Current (GPIO 35) | 0 to 8 A | above 5 A |

The LED on GPIO 2 lights up and the dashboard banner turns red.

| Normal | Fault |
|:---:|:---:|
| ![Normal state](docs/shot-normal.png) | ![Fault state](docs/shot-fault.png) |

## 🔌 API

Interactive docs: `http://localhost:8000/docs`

| Endpoint | Purpose |
|---|---|
| `GET /health` | Liveness and MQTT state (no auth) |
| `GET /api/latest`, `/api/status` | Newest reading, online/offline |
| `GET /api/history?from=&to=&limit=` | Stored readings |
| `GET /api/stats`, `/api/faults` | Min/max/average, kWh, cost, fault events |
| `GET /api/export.csv` | CSV download |
| `GET/POST /api/limits` | Read or change fault limits |
| `WS /ws/live` | Live readings |

**MQTT payload**

```json
{"voltage": 230.0, "current": 3.0, "power": 690.0,
 "energy_kwh": 0.0001, "status": "NORMAL", "uptime_ms": 2000}
```

## ⚙️ Configuration

All settings are environment variables, listed in [.env.example](.env.example): `API_KEY`, `TELEGRAM_*`, `DEMO_MODE`, `CORS_ORIGINS`, `TARIFF_PER_KWH`, `CURRENCY` and more.

> ⚠️ The default public MQTT broker can be read and written by anyone. Do not send sensitive data. For real hardware, use a private broker.

## ✅ Tests

```powershell
cd backend
pip install -r requirements-dev.txt
python test_backend.py
ruff check .

cd ../frontend
pnpm test
```

## 🗺️ Roadmap

- [ ] Split `backend/main.py` into modules
- [ ] Multi-device support
- [ ] Run on real ESP32 hardware with a private broker

## 📚 More

[Docker guide](docs/docker.md) · [Test scenarios](docs/testing.md) · [Progress log](TODO.md) · [Study notes](learn/index.html)
