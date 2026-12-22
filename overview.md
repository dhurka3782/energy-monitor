# Project overview: Smart Energy Monitor

## 1. What it does

It watches voltage and current, works out power and energy, detects faults, and shows everything on a live web dashboard.

It is a **simulation**: two potentiometers in Wokwi stand in for the voltage and current sensors, and power is DC (`P = V × I`).

## 2. How it works

```mermaid
flowchart LR
    ESP["ESP32 firmware"] -- "telemetry, online/offline" --> MQTT(("MQTT broker"))
    MQTT --> API["FastAPI backend"]
    API <--> DB[("SQLite")]
    API -- "WebSocket: live readings" --> UI["React dashboard"]
    UI -- "REST: history, stats, limits" --> API
    API -- "new limits" --> MQTT
    MQTT --> ESP
```

### The journey of one reading

1. **Sample.** The ESP32 reads both inputs every 100 ms and keeps a moving average of the last 10 samples.
2. **Calculate.** Every 2 s it converts the averages to volts (180 to 260) and amps (0 to 8), then works out power and accumulated kWh.
3. **Decide.** It marks the reading `NORMAL` or `FAULT`, and drives the LEDs.
4. **Publish.** It sends the reading as JSON to the MQTT broker.
5. **Check.** The backend rejects anything with missing fields, wrong types or an unknown status.
6. **Enrich and store.** It adds the arrival time and an early warning if the value jumped unusually, then saves it to SQLite.
7. **Push.** The WebSocket sends it to the dashboard, checking for new data every 0.5 s.
8. **Show.** React updates the gauge, cards, chart and fault log, and raises an alert if a new fault started.

## 3. Tech stack

| Layer | Technology | Used for |
|---|---|---|
| Device | ESP32, C++ (Arduino framework) | Reading inputs, fault logic, publishing |
| Device library | PubSubClient | MQTT on the ESP32 |
| Build and simulation | PlatformIO, Wokwi | Compiling and running the firmware without hardware |
| Messaging | MQTT (public HiveMQ by default, Mosquitto in Docker) | Carrying data between device and backend |
| Backend | Python, FastAPI, Uvicorn | REST API and WebSocket |
| Backend libraries | paho-mqtt, Pydantic, pydantic-settings | MQTT client, input validation, settings |
| Database | SQLite | Reading history |
| Frontend | React 18, Vite | Dashboard |
| Frontend libraries | Recharts, lucide-react, Fontsource | Charts, icons, fonts |
| App shell | Web app manifest, service worker | Installable PWA |
| Alerts | Toast, sound, browser notification, Telegram (optional) | Telling the user about faults |
| Testing and quality | Python test script, Vitest, Ruff | Tests and linting |
| Delivery | Docker Compose, nginx, GitHub Actions | One-command run and CI |
| Package manager | pnpm | Frontend dependencies |

## 4. Each part in detail

### Firmware (`firmware/main.cpp`)

| Feature | How it works | Why |
|---|---|---|
| Moving-average filter | Ring buffer of 10 ADC samples | Smooths noisy readings |
| Non-blocking timers | `millis()` instead of `delay()` | Sampling and LEDs never freeze |
| Auto-reconnect | Retries Wi-Fi and MQTT every 5 s | Keeps working through network drops |
| Fault limits | Under 200 V, over 250 V or over 5 A | Defines a fault |
| Hysteresis | Must return 3 V or 0.2 A inside the limit to clear | Stops the status flickering |
| Warning LED | Lights when within 10 V or 0.5 A of a limit | Early sign before a fault |
| Last will | Broker publishes `offline` if the device vanishes | Backend knows the device is gone |
| Remote limits | Receives new limits on the `config` topic and checks they are sane | No re-flashing needed |

### Backend (`backend/main.py`)

- **MQTT runs in a background thread**, so it never blocks web requests. A lock protects the database.
- **Memory and disk:** the newest 100 readings stay in memory for quick access, and SQLite keeps up to 20,000.
- **Early warning:** a z-score compares each normal reading with the last 30. A score above 3 is flagged as unusual.
- **Offline detection:** no data for 10 s, or an `offline` last-will message, marks the device offline.
- **Telegram alert:** sent only when the status changes from `NORMAL` to `FAULT`, in its own thread.
- **Optional API key:** protects `/api/*` and the WebSocket.
- **Demo mode:** `DEMO_MODE=1` generates data with no broker.

### Frontend (`frontend/src`)

| File | Job |
|---|---|
| `App.jsx` | Page layout and state |
| `useLiveData.js` | WebSocket, reconnect every 3 s, history loading, pause |
| `api.js` | Backend address, API key, CSV download |
| `components/` | Gauge, charts, cost card, limits form, toasts, toolbar |
| `public/sw.js` | Caches the app files only, never live data |

### Fake device (`backend/simulate.py`)

Publishes the same kind of JSON as the ESP32 every 2 s, and injects an under-voltage and an over-current fault each minute.

## 5. MQTT topics

All start with `energy-monitor/yuv-968402/`.

| Topic | Direction | Content |
|---|---|---|
| `telemetry` | Device to backend | One reading every 2 s |
| `status` | Device to backend | `online` or `offline` (retained) |
| `config` | Backend to device | New fault limits (retained) |

## 6. API

| Endpoint | Purpose |
|---|---|
| `GET /health` | Backend and MQTT state |
| `GET /api/latest` | Newest reading |
| `GET /api/status` | Device online or offline |
| `GET /api/history` | Past readings |
| `GET /api/stats` | Min, max, average, kWh, cost, fault count |
| `GET /api/faults` | Fault events |
| `GET /api/hourly` | kWh per hour |
| `GET /api/export.csv` | CSV download |
| `GET`, `POST /api/limits` | Read or change fault limits |
| `WS /ws/live` | Live readings |

## 7. How to run

```bash
docker compose --profile sim up --build
```

Then open http://localhost:5173. For the Wokwi route, see the [README](README.md).

## 8. Current limitations

- Simulated sensors and DC power only, not a real AC energy meter.
- The public MQTT broker can be read and written by anyone.
- One device only.
- The backend keeps changed limits in memory, so after a restart it shows the defaults while the device may still use the new ones.
- The fake device and demo mode use fixed limits without hysteresis.
