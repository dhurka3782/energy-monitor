# Smart Energy Monitoring & Fault Detection System
ESP32 (C++) → MQTT → Python FastAPI → React dashboard. Simulation only (Wokwi).
See [TODO.md](TODO.md) for progress and [learn/index.html](learn/index.html) for study notes.

## Run firmware
`pio run`, then F1 → **Wokwi: Start Simulator** (Wokwi VS Code extension).

## Run backend
```
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```
Docs: http://localhost:8000/docs  ·  Set `MQTT_TOPIC` env var if you changed the topic.

## Run frontend
```
cd frontend
pnpm install
pnpm dev
```

## Architecture
![data flow](learn/img/dataflow.svg)

## MQTT payload (topic `energy-monitor/yuv-968402/telemetry`)
```json
{"voltage": 230.0, "current": 3.0, "power": 690.0,
 "energy_kwh": 0.0001, "status": "NORMAL", "uptime_ms": 2000}
```
Fault if voltage < 200 V or > 250 V, or current > 5 A.

## Tests
```
cd backend
pip install -r requirements-dev.txt
venv\Scripts\python test_backend.py
```
Manual scenarios: [docs/testing.md](docs/testing.md).

## Disclaimer
Simulation only. Power is DC (P = V x I), not a real AC energy meter. The public HiveMQ broker is readable by anyone, so keep the topic unique and send no sensitive data.
