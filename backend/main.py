"""Smart Energy Monitor - FastAPI backend.

ESP32 --MQTT--> this backend --REST / WebSocket--> React dashboard
Settings come from environment variables or a .env file (see Settings).
"""
import asyncio
import csv
import io
import json
import logging
import os
import sqlite3
import threading
import time
import urllib.parse
import urllib.request
from collections import deque
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from statistics import mean, pstdev
from typing import Any

import paho.mqtt.client as mqtt
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

Reading = dict[str, Any]


# ---------- S37: settings (typed, from env / .env) ----------
class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    mqtt_host: str = "broker.hivemq.com"
    mqtt_port: int = 1883
    mqtt_topic: str = "energy-monitor/yuv-968402/telemetry"  # must match firmware/main.cpp
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"  # comma-separated
    api_key: str = ""                 # S23: empty = auth off
    telegram_bot_token: str = ""      # S22
    telegram_chat_id: str = ""
    demo_mode: bool = False           # S20: generate fake readings, no broker
    db_path: str = os.path.join(os.path.dirname(os.path.abspath(__file__)), "energy.db")
    max_rows: int = 20000             # SQLite retention (about 11 h at one reading / 2 s)
    tariff_per_kwh: float = 30.0      # S36: price of 1 kWh (rough LKR average; real CEB tariff is tiered)
    currency: str = "LKR"
    offline_after_s: float = 10.0     # S31: no data for this long = device offline
    log_level: str = "INFO"


settings = Settings()
logging.basicConfig(level=settings.log_level.upper(), format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("energy")

MQTT_HOST = settings.mqtt_host
MQTT_PORT = settings.mqtt_port
MQTT_TOPIC = settings.mqtt_topic
_BASE_TOPIC = MQTT_TOPIC.rsplit("/", 1)[0]
TOPIC_CONFIG = f"{_BASE_TOPIC}/config"   # backend -> device (S27)
TOPIC_STATUS = f"{_BASE_TOPIC}/status"   # device last-will "online"/"offline" (S30)
CORS_ORIGINS = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
API_KEY = settings.api_key
TELEGRAM_BOT_TOKEN = settings.telegram_bot_token
TELEGRAM_CHAT_ID = settings.telegram_chat_id
DEMO_MODE = settings.demo_mode
DB_PATH = settings.db_path

REQUIRED_FIELDS = ("voltage", "current", "power", "energy_kwh", "status", "uptime_ms")

latest_data: Reading = {}
history: deque[Reading] = deque(maxlen=100)  # newest 100 readings, for the quick REST/WebSocket path
device: dict[str, str | None] = {"lwt": None}  # last "online"/"offline" message from the device
limits: dict[str, float] = {"low_voltage": 200.0, "high_voltage": 250.0, "max_current": 5.0}

# ---------- SQLite: readings survive backend restarts ----------
db_lock = threading.Lock()  # paho thread writes, request threads read
db = sqlite3.connect(DB_PATH, check_same_thread=False)
db.execute("""CREATE TABLE IF NOT EXISTS readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT, voltage REAL, current REAL, power REAL,
    energy_kwh REAL, status TEXT, uptime_ms INTEGER, received_at TEXT)""")
db.execute("CREATE INDEX IF NOT EXISTS idx_readings_time ON readings (received_at)")
db.commit()

COLS = ("voltage", "current", "power", "energy_kwh", "status", "uptime_ms", "received_at")


def save_reading(r: Reading) -> None:
    with db_lock:
        db.execute(f"INSERT INTO readings ({','.join(COLS)}) VALUES ({','.join('?' * len(COLS))})",
                   [r[c] for c in COLS])
        db.execute("DELETE FROM readings WHERE id <= (SELECT MAX(id) FROM readings) - ?", (settings.max_rows,))
        db.commit()


def load_history() -> None:
    with db_lock:
        rows = db.execute(f"SELECT {','.join(COLS)} FROM readings ORDER BY id DESC LIMIT 100").fetchall()
    for row in reversed(rows):  # oldest first
        history.append(dict(zip(COLS, row, strict=True)))
    if history:
        latest_data.update(history[-1])


load_history()


def parse_time(value: str | None) -> str | None:
    """ISO text -> normalized UTC ISO text (so string comparison in SQL is correct)."""
    if value is None:
        return None
    try:
        # a '+' in a URL query arrives as a space: put it back
        dt = datetime.fromisoformat(value.strip().replace(" ", "+").replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(status_code=422, detail=f"Bad time '{value}', use ISO 8601") from None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC).isoformat()


def query_readings(start: str | None = None, end: str | None = None, limit: int | None = None) -> list[Reading]:
    """Readings in [start, end], oldest first. With a limit: the NEWEST `limit` rows of the range."""
    sql, args = f"SELECT {','.join(COLS)} FROM readings WHERE 1=1", []
    if start:
        sql += " AND received_at >= ?"
        args.append(start)
    if end:
        sql += " AND received_at <= ?"
        args.append(end)
    sql += " ORDER BY id DESC"
    if limit:
        sql += " LIMIT ?"
        args.append(limit)
    with db_lock:
        rows = db.execute(sql, args).fetchall()
    return [dict(zip(COLS, row, strict=True)) for row in reversed(rows)]


def validate(payload: Any) -> Reading | None:
    """Return a cleaned reading, or None if the payload is invalid."""
    if not isinstance(payload, dict):
        return None
    if any(field not in payload for field in REQUIRED_FIELDS):
        return None
    try:
        reading: Reading = {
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
    reading["received_at"] = datetime.now(UTC).isoformat()
    return reading


# ---------- S35: early warning (z-score against the recent past) ----------
Z_LIMIT = 3.0
MIN_STD = {"voltage": 1.0, "current": 0.1}  # floor so a very steady signal does not cause false alarms


def anomaly_reason(reading: Reading, recent: list[Reading]) -> str | None:
    """Warn when a NORMAL reading jumps far away from the rolling mean of the last 30 readings."""
    if reading["status"] != "NORMAL" or len(recent) < 10:
        return None
    for key, unit in (("voltage", "V"), ("current", "A")):
        values = [r[key] for r in recent[-30:]]
        std = max(pstdev(values), MIN_STD[key])
        z = (reading[key] - mean(values)) / std
        if abs(z) > Z_LIMIT:
            return f"Unusual {key}: {reading[key]:.2f} {unit} (z={z:+.1f})"
    return None


# ---------- MQTT callbacks (run in paho's background thread) ----------
def on_connect(client: mqtt.Client, userdata: Any, flags: Any, reason_code: Any, properties: Any = None) -> None:
    if reason_code == 0:
        log.info("MQTT connected, subscribing to %s and %s", MQTT_TOPIC, TOPIC_STATUS)
        client.subscribe([(MQTT_TOPIC, 0), (TOPIC_STATUS, 1)])
    else:
        log.warning("MQTT connect failed: %s", reason_code)


def on_message(client: Any, userdata: Any, msg: Any) -> None:
    topic = getattr(msg, "topic", MQTT_TOPIC)
    if topic == TOPIC_STATUS:
        device["lwt"] = msg.payload.decode("utf-8", "replace").strip()
        log.info("Device status: %s", device["lwt"])
        return
    try:
        payload = json.loads(msg.payload.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        log.warning("Ignored: not valid JSON")
        return
    reading = validate(payload)
    if reading is None:
        log.warning("Ignored: invalid payload %s", payload)
        return
    previous_status = latest_data.get("status")
    reading["warning"] = anomaly_reason(reading, list(history))
    device["lwt"] = "online"  # data is arriving, so it is online
    latest_data.clear()
    latest_data.update(reading)
    history.append(reading)
    save_reading(reading)
    if reading["status"] == "FAULT" and previous_status == "NORMAL":  # only on the change
        threading.Thread(target=notify_fault, args=(reading,), daemon=True).start()


# ---------- S22: Telegram alert ----------
def send_telegram(text: str) -> None:
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    data = urllib.parse.urlencode({"chat_id": TELEGRAM_CHAT_ID, "text": text}).encode()
    urllib.request.urlopen(url, data, timeout=10).read()


def notify_fault(reading: Reading) -> None:
    """Runs in its own thread so a slow network never blocks MQTT handling."""
    if not (TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID):
        return
    text = (f"FAULT: {reading['voltage']} V, {reading['current']} A, {reading['power']} W "
            f"(simulated energy monitor)")
    try:
        send_telegram(text)
    except Exception as e:  # alert failure must never crash the backend
        log.error("Alert failed: %s", e)


# ---------- S20: demo mode ----------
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
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    stop = threading.Event()
    if DEMO_MODE:
        threading.Thread(target=demo_loop, args=(stop,), daemon=True).start()
    else:
        mqtt_client.connect_async(MQTT_HOST, MQTT_PORT)  # does not crash if offline
        mqtt_client.loop_start()                         # background thread
    yield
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

auth = [Depends(check_key)]


# ---------- S31: device online/offline ----------
def device_state() -> dict[str, Any]:
    seen = latest_data.get("received_at")
    age = None
    if seen:
        age = round((datetime.now(UTC) - datetime.fromisoformat(seen)).total_seconds(), 1)
    online = age is not None and age <= settings.offline_after_s and device["lwt"] != "offline"
    return {"online": online, "last_seen_s": age, "last_seen_at": seen,
            "device_status": device["lwt"], "offline_after_s": settings.offline_after_s}


# ---------- basic endpoints ----------
@app.get("/")
def home() -> dict[str, str]:
    return {"message": "Energy Monitoring API running"}


@app.get("/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "mqtt_connected": mqtt_client.is_connected(), "demo_mode": DEMO_MODE,
            "readings_in_memory": len(history)}


@app.get("/api/latest", dependencies=auth)
def get_latest() -> Reading:
    return latest_data or {"status": "WAITING"}


@app.get("/api/status", dependencies=auth)
def get_status() -> dict[str, Any]:
    return device_state()


@app.get("/api/history", dependencies=auth)
def get_history(
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    limit: int | None = Query(default=None, ge=1, le=5000),
) -> list[Reading]:
    """No parameters: newest 100 readings from memory. With from/to/limit: queried from SQLite."""
    if from_ is None and to is None and limit is None:
        return list(history)
    return query_readings(parse_time(from_), parse_time(to), limit or 100)


# ---------- S32: stats and faults ----------
def kwh_deltas(rows: list[Reading]) -> list[tuple[Reading, float]]:
    """(reading, kWh used since the previous reading). A drop means the ESP32 rebooted (counter restarted at 0)."""
    out = []
    for prev, cur in zip(rows, rows[1:], strict=False):
        delta = cur["energy_kwh"] - prev["energy_kwh"]
        out.append((cur, delta if delta >= 0 else cur["energy_kwh"]))
    return out


def kwh_between(rows: list[Reading]) -> float:
    return sum(delta for _, delta in kwh_deltas(rows))


def fault_events(rows: list[Reading]) -> list[Reading]:
    """Readings where status switched to FAULT (one event per fault, not one per reading)."""
    events, previous = [], "NORMAL"
    for r in rows:
        if r["status"] == "FAULT" and previous != "FAULT":
            events.append({**r, "reasons": fault_reasons(r)})
        previous = r["status"]
    return events


def fault_reasons(r: Reading) -> list[str]:
    reasons = []
    if r["voltage"] < limits["low_voltage"]:
        reasons.append(f"Under-voltage {r['voltage']:.1f} V")
    if r["voltage"] > limits["high_voltage"]:
        reasons.append(f"Over-voltage {r['voltage']:.1f} V")
    if r["current"] > limits["max_current"]:
        reasons.append(f"Over-current {r['current']:.2f} A")
    return reasons


def summary(values: list[float]) -> dict[str, float | None]:
    if not values:
        return {"min": None, "max": None, "avg": None}
    return {"min": round(min(values), 2), "max": round(max(values), 2), "avg": round(mean(values), 2)}


@app.get("/api/stats", dependencies=auth)
def get_stats(from_: str | None = Query(default=None, alias="from"), to: str | None = None) -> dict[str, Any]:
    """min/max/avg, kWh, cost and fault count. Default range = today (UTC)."""
    start = parse_time(from_) or datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
    rows = query_readings(start, parse_time(to))
    kwh = kwh_between(rows)
    return {
        "from": start, "readings": len(rows),
        "voltage": summary([r["voltage"] for r in rows]),
        "current": summary([r["current"] for r in rows]),
        "power": summary([r["power"] for r in rows]),
        "kwh": round(kwh, 6),
        "cost": round(kwh * settings.tariff_per_kwh, 4),   # S36
        "tariff_per_kwh": settings.tariff_per_kwh, "currency": settings.currency,
        "fault_count": len(fault_events(rows)),
    }


@app.get("/api/faults", dependencies=auth)
def get_faults(limit: int = Query(default=50, ge=1, le=500)) -> list[Reading]:
    """Newest fault events first."""
    return fault_events(query_readings())[::-1][:limit]


@app.get("/api/hourly", dependencies=auth)
def get_hourly(hours: int = Query(default=12, ge=1, le=168)) -> list[dict[str, Any]]:
    """kWh used per clock hour (UTC) for the last `hours` hours, oldest first. Hours without data are 0."""
    now = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
    starts = [now - timedelta(hours=h) for h in range(hours - 1, -1, -1)]
    buckets = {t.isoformat()[:13]: 0.0 for t in starts}      # "2026-12-21T10"
    for cur, delta in kwh_deltas(query_readings(starts[0].isoformat())):
        key = cur["received_at"][:13]
        if key in buckets:
            buckets[key] += delta
    return [{"hour": f"{k}:00:00+00:00", "kwh": round(v, 6)} for k, v in buckets.items()]


# ---------- S34: CSV export ----------
@app.get("/api/export.csv", dependencies=auth)
def export_csv(from_: str | None = Query(default=None, alias="from"), to: str | None = None) -> Response:
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(COLS)
    for r in query_readings(parse_time(from_), parse_time(to)):
        writer.writerow([r[c] for c in COLS])
    return Response(out.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": 'attachment; filename="energy-readings.csv"'})


# ---------- S27: change the fault limits on the device ----------
class Limits(BaseModel):
    low_voltage: float = Field(ge=100, le=300)
    high_voltage: float = Field(ge=100, le=300)
    max_current: float = Field(gt=0, le=20)

    @model_validator(mode="after")
    def low_below_high(self) -> "Limits":
        if self.low_voltage >= self.high_voltage:
            raise ValueError("low_voltage must be below high_voltage")
        return self


def publish_config(new: Limits) -> bool:
    """Retained message: the ESP32 gets it even if it connects later."""
    info = mqtt_client.publish(TOPIC_CONFIG, new.model_dump_json(), qos=1, retain=True)
    return info.rc == mqtt.MQTT_ERR_SUCCESS


@app.get("/api/limits", dependencies=auth)
def get_limits() -> dict[str, float]:
    return limits


@app.post("/api/limits", dependencies=auth)
def set_limits(new: Limits) -> dict[str, Any]:
    sent = False if DEMO_MODE else publish_config(new)
    limits.update(new.model_dump())
    return {"limits": limits, "sent_to_device": sent}


# ---------- WebSocket ----------
@app.websocket("/ws/live")
async def live_data(websocket: WebSocket, api_key: str = Query(default="")) -> None:
    if API_KEY and api_key != API_KEY:
        await websocket.close(code=1008)  # policy violation
        return
    await websocket.accept()

    def message() -> Reading:
        return {**(latest_data or {"status": "WAITING"}), "online": device_state()["online"]}

    try:
        first = message()
        await websocket.send_json(first)  # first message at once
        last_sent, last_online = latest_data.get("received_at"), first["online"]
        while True:
            await asyncio.sleep(0.5)
            current, online = latest_data.get("received_at"), device_state()["online"]
            if current != last_sent or online != last_online:  # new reading, or went online/offline
                last_sent, last_online = current, online
                await websocket.send_json(message())
    except WebSocketDisconnect:
        log.info("Dashboard disconnected")
