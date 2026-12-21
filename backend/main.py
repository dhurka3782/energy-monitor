"""Smart Energy Monitor - FastAPI backend.

ESP32 --MQTT--> this backend --REST / WebSocket--> React dashboard
"""
import asyncio
import json
import os
import sqlite3
import threading
import time
import urllib.parse
import urllib.request
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone

import paho.mqtt.client as mqtt
from fastapi import Depends, FastAPI, Header, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

# Must match MQTT_TOPIC in firmware/main.cpp
MQTT_HOST = os.getenv("MQTT_HOST", "broker.hivemq.com")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))
MQTT_TOPIC = os.getenv("MQTT_TOPIC", "energy-monitor/yuv-968402/telemetry")

# Comma-separated list; add your deployed frontend URL here
CORS_ORIGINS = [o.strip() for o in os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]

# S23: if API_KEY is set, REST needs header X-API-Key and WebSocket needs ?api_key=
API_KEY = os.getenv("API_KEY", "")
# S22: Telegram alert on NORMAL -> FAULT (both must be set, otherwise alerts are off)
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
TELEGRAM_CHAT_ID = os.getenv("TELEGRAM_CHAT_ID", "")
# S20: no broker/ESP32 needed; the backend generates fake readings itself
DEMO_MODE = os.getenv("DEMO_MODE", "") == "1"

DB_PATH = os.getenv("DB_PATH", os.path.join(os.path.dirname(os.path.abspath(__file__)), "energy.db"))

REQUIRED_FIELDS = ("voltage", "current", "power", "energy_kwh", "status", "uptime_ms")

latest_data: dict = {}
history: deque = deque(maxlen=100)  # keeps only the newest 100 readings

# ---- SQLite: readings survive backend restarts ----
db_lock = threading.Lock()  # paho thread writes, startup reads
db = sqlite3.connect(DB_PATH, check_same_thread=False)
db.execute("""CREATE TABLE IF NOT EXISTS readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT, voltage REAL, current REAL, power REAL,
    energy_kwh REAL, status TEXT, uptime_ms INTEGER, received_at TEXT)""")
db.commit()

COLS = ("voltage", "current", "power", "energy_kwh", "status", "uptime_ms", "received_at")


def save_reading(r: dict) -> None:
    with db_lock:
        db.execute(f"INSERT INTO readings ({','.join(COLS)}) VALUES ({','.join('?' * len(COLS))})",
                   [r[c] for c in COLS])
        db.execute("DELETE FROM readings WHERE id <= (SELECT MAX(id) FROM readings) - 1000")  # keep 1000 rows
        db.commit()


def load_history() -> None:
    with db_lock:
        rows = db.execute(f"SELECT {','.join(COLS)} FROM readings ORDER BY id DESC LIMIT 100").fetchall()
    for row in reversed(rows):  # oldest first
        history.append(dict(zip(COLS, row)))
    if history:
        latest_data.update(history[-1])


load_history()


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
    previous_status = latest_data.get("status")
    latest_data.clear()
    latest_data.update(reading)
    history.append(reading)
    save_reading(reading)
    if reading["status"] == "FAULT" and previous_status == "NORMAL":  # only on the change
        threading.Thread(target=notify_fault, args=(reading,), daemon=True).start()


def send_telegram(text: str) -> None:
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    data = urllib.parse.urlencode({"chat_id": TELEGRAM_CHAT_ID, "text": text}).encode()
    urllib.request.urlopen(url, data, timeout=10).read()


def notify_fault(reading: dict) -> None:
    """Runs in its own thread so a slow network never blocks MQTT handling."""
    if not (TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID):
        return
    text = (f"FAULT: {reading['voltage']} V, {reading['current']} A, {reading['power']} W "
            f"(simulated energy monitor)")
    try:
        send_telegram(text)
    except Exception as e:  # alert failure must never crash the backend
        print("Alert failed:", e)


def demo_loop(stop: threading.Event) -> None:
    import simulate
    start, energy = time.time(), 0.0
    while not stop.wait(2.0):
        t = time.time() - start
        r = simulate.make_reading(t, energy, int(t * 1000))
        energy += r["power"] / 1000 * 2.0 / 3600
        on_message(None, None, type("Msg", (), {"payload": json.dumps(r).encode()}))


def check_key(x_api_key: str = Header(default="")) -> None:
    if API_KEY and x_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="Invalid or missing API key")


mqtt_client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
mqtt_client.on_connect = on_connect
mqtt_client.on_message = on_message


@asynccontextmanager
async def lifespan(app: FastAPI):
    # startup
    stop = threading.Event()
    if DEMO_MODE:
        threading.Thread(target=demo_loop, args=(stop,), daemon=True).start()
    else:
        mqtt_client.connect_async(MQTT_HOST, MQTT_PORT)  # does not crash if offline
        mqtt_client.loop_start()                         # background thread
    yield
    # shutdown
    stop.set()
    if not DEMO_MODE:
        mqtt_client.loop_stop()
        mqtt_client.disconnect()


app = FastAPI(title="Smart Energy Monitoring API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {"message": "Energy Monitoring API running"}


@app.get("/api/latest", dependencies=[Depends(check_key)])
def get_latest():
    return latest_data or {"status": "WAITING"}


@app.get("/api/history", dependencies=[Depends(check_key)])
def get_history():
    return list(history)


@app.websocket("/ws/live")
async def live_data(websocket: WebSocket, api_key: str = Query(default="")):
    if API_KEY and api_key != API_KEY:
        await websocket.close(code=1008)  # policy violation
        return
    await websocket.accept()
    try:
        await websocket.send_json(latest_data or {"status": "WAITING"})  # first message at once
        last_sent = latest_data.get("received_at")
        while True:
            await asyncio.sleep(0.5)
            current = latest_data.get("received_at")
            if current != last_sent:  # push only when a new reading arrived
                last_sent = current
                await websocket.send_json(dict(latest_data))
    except WebSocketDisconnect:
        print("Dashboard disconnected")
