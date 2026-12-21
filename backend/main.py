"""Smart Energy Monitor - FastAPI backend.

ESP32 --MQTT--> this backend --REST / WebSocket--> React dashboard
"""
import asyncio
import json
import os
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone

import paho.mqtt.client as mqtt
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

# Must match MQTT_TOPIC in firmware/main.cpp
MQTT_HOST = os.getenv("MQTT_HOST", "broker.hivemq.com")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))
MQTT_TOPIC = os.getenv("MQTT_TOPIC", "energy-monitor/yuv-968402/telemetry")

REQUIRED_FIELDS = ("voltage", "current", "power", "energy_kwh", "status", "uptime_ms")

latest_data: dict = {}
history: deque = deque(maxlen=100)  # keeps only the newest 100 readings


def validate(payload: dict) -> dict | None:
    """Return a cleaned reading, or None if the payload is invalid."""
    if not isinstance(payload, dict):
        return None
    if any(field not in payload for field in REQUIRED_FIELDS):
        return None
    try:
        reading = {
            "voltage": float(payload["voltage"]),
            "current": float(payload["current"]),
            "power": float(payload["power"]),
            "energy_kwh": float(payload["energy_kwh"]),
            "status": str(payload["status"]),
            "uptime_ms": int(payload["uptime_ms"]),
        }
    except (TypeError, ValueError):
        return None
    if reading["status"] not in ("NORMAL", "FAULT"):
        return None
    reading["received_at"] = datetime.now(timezone.utc).isoformat()
    return reading


# ---- MQTT callbacks (run in paho's background thread) ----
def on_connect(client, userdata, flags, reason_code, properties):
    if reason_code == 0:
        print(f"MQTT connected, subscribing to {MQTT_TOPIC}")
        client.subscribe(MQTT_TOPIC)
    else:
        print(f"MQTT connect failed: {reason_code}")


def on_message(client, userdata, msg):
    try:
        payload = json.loads(msg.payload.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        print("Ignored: not valid JSON")
        return
    reading = validate(payload)
    if reading is None:
        print("Ignored: invalid payload", payload)
        return
    latest_data.clear()
    latest_data.update(reading)
    history.append(reading)


mqtt_client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
mqtt_client.on_connect = on_connect
mqtt_client.on_message = on_message


@asynccontextmanager
async def lifespan(app: FastAPI):
    # startup
    mqtt_client.connect_async(MQTT_HOST, MQTT_PORT)  # does not crash if offline
    mqtt_client.loop_start()                         # background thread
    yield
    # shutdown
    mqtt_client.loop_stop()
    mqtt_client.disconnect()


app = FastAPI(title="Smart Energy Monitoring API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {"message": "Energy Monitoring API running"}


@app.get("/api/latest")
def get_latest():
    return latest_data or {"status": "WAITING"}


@app.get("/api/history")
def get_history():
    return list(history)


@app.websocket("/ws/live")
async def live_data(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            await websocket.send_json(latest_data or {"status": "WAITING"})
            await asyncio.sleep(1)
    except WebSocketDisconnect:
        print("Dashboard disconnected")
