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
