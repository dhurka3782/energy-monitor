"""Run: venv\\Scripts\\python test_backend.py   (or: pytest)"""
import json
import os
import threading
import time

os.environ["DB_PATH"] = ":memory:"  # never touch the real energy.db
os.environ["TARIFF_PER_KWH"] = "10"

from fastapi.testclient import TestClient  # noqa: E402

import main  # noqa: E402
import simulate  # noqa: E402

GOOD = {"voltage": 230.0, "current": 3.0, "power": 690.0,
        "energy_kwh": 0.0001, "status": "NORMAL", "uptime_ms": 2000}


class Msg:
    def __init__(self, data, topic=None):
        self.payload = data if isinstance(data, bytes) else json.dumps(data).encode()
        if topic:
            self.topic = topic


def reset():
    main.history.clear()
    main.latest_data.clear()
    main.device["lwt"] = None
    with main.db_lock:
        main.db.execute("DELETE FROM readings")
        main.db.commit()


def row(minute, status="NORMAL", voltage=230.0, current=3.0, kwh=0.0):
    """A reading at 2026-12-21 10:<minute> UTC, saved straight into SQLite."""
    r = {"voltage": voltage, "current": current, "power": voltage * current, "energy_kwh": kwh,
         "status": status, "uptime_ms": minute * 60000, "received_at": f"2026-12-21T10:{minute:02d}:00+00:00"}
    main.save_reading(r)
    return r


# ---------- validation / message flow ----------
def test_validate():
    assert main.validate(GOOD)["voltage"] == 230.0
    assert main.validate({**GOOD, "status": "BOOM"}) is None
    assert main.validate({k: v for k, v in GOOD.items() if k != "power"}) is None


def test_validate_edge_cases():
    assert main.validate([1, 2]) is None
    assert main.validate({**GOOD, "uptime_ms": None}) is None
    assert main.validate({**GOOD, "voltage": "230"})["voltage"] == 230.0   # numeric string is accepted
    assert main.validate({**GOOD, "status": "fault"}) is None             # case-sensitive


def test_message_flow_and_api():
    reset()
    main.on_message(None, None, Msg(GOOD))
    main.on_message(None, None, Msg(b"not json"))
    c = TestClient(main.app)  # no 'with': skips lifespan, so no real MQTT connection
    assert c.get("/api/latest").json()["status"] == "NORMAL"
    assert len(c.get("/api/history").json()) == 1
    with c.websocket_connect("/ws/live") as ws:
        first = ws.receive_json()
        assert first["voltage"] == 230.0
        assert first["online"] is True


def test_health_and_cors():
    c = TestClient(main.app)
    assert c.get("/health").json()["status"] == "ok"
    assert "http://localhost:5173" in main.CORS_ORIGINS


# ---------- simulator, demo mode ----------
def test_simulator_readings_are_valid():
    seen = set()
    for t in range(120):  # two full fault cycles
        r = simulate.make_reading(t, 0.001, t * 1000)
        assert main.validate(r) is not None
        seen.add(r["status"])
    assert seen == {"NORMAL", "FAULT"}


def test_demo_mode_fills_data():
    reset()
    stop = threading.Event()
    stop.wait = lambda t: bool(main.latest_data)  # run exactly one loop pass
    main.demo_loop(stop)
    assert main.latest_data["status"] in ("NORMAL", "FAULT")


# ---------- S23 API key ----------
def test_api_key():
    main.API_KEY = "secret"
    try:
        c = TestClient(main.app)
        assert c.get("/api/latest").status_code == 401
        assert c.get("/api/latest", headers={"X-API-Key": "wrong"}).status_code == 401
        assert c.get("/api/latest", headers={"X-API-Key": "secret"}).status_code == 200
        assert c.get("/").status_code == 200
        assert c.get("/health").status_code == 200
        rejected = False
        try:
            with c.websocket_connect("/ws/live") as ws:
                ws.receive_json()
        except Exception:
            rejected = True
        assert rejected, "websocket without key must be rejected"
        with c.websocket_connect("/ws/live?api_key=secret") as ws:
            assert "status" in ws.receive_json()
    finally:
        main.API_KEY = ""


# ---------- S22 alert ----------
def test_fault_alert_only_on_change():
    reset()
    sent = []
    orig = (main.send_telegram, main.TELEGRAM_BOT_TOKEN, main.TELEGRAM_CHAT_ID)
    main.send_telegram, main.TELEGRAM_BOT_TOKEN, main.TELEGRAM_CHAT_ID = sent.append, "t", "c"
    try:
        main.on_message(None, None, Msg(GOOD))                            # NORMAL
        bad = {**GOOD, "status": "FAULT", "voltage": 190.0}
        main.on_message(None, None, Msg(bad))                             # NORMAL -> FAULT: alert
        main.on_message(None, None, Msg({**bad, "uptime_ms": 4000}))      # still FAULT: no alert
        time.sleep(0.3)                                                   # alert runs in a thread
        assert len(sent) == 1
        assert "190" in sent[0]
    finally:
        main.send_telegram, main.TELEGRAM_BOT_TOKEN, main.TELEGRAM_CHAT_ID = orig


# ---------- S31 online / offline ----------
def test_status_online_offline():
    reset()
    c = TestClient(main.app)
    assert c.get("/api/status").json()["online"] is False      # nothing received yet
    main.on_message(None, None, Msg(GOOD))
    assert c.get("/api/status").json()["online"] is True
    main.on_message(None, None, Msg(b"offline", topic=main.TOPIC_STATUS))   # last-will message
    s = c.get("/api/status").json()
    assert s["online"] is False
    assert s["device_status"] == "offline"
    main.latest_data["received_at"] = "2020-01-01T00:00:00+00:00"          # very old data
    main.device["lwt"] = "online"
    assert c.get("/api/status").json()["online"] is False


# ---------- S32 / S33 / S34 / S36 ----------
def seed():
    reset()
    row(0, kwh=0.0010)
    row(1, kwh=0.0020)
    row(2, "FAULT", voltage=190.0, kwh=0.0030)
    row(3, "FAULT", voltage=185.0, kwh=0.0040)     # same fault continues: still ONE event
    row(4, kwh=0.0005)                             # counter dropped: ESP32 rebooted
    row(5, kwh=0.0015)
    row(6, "FAULT", current=6.5, kwh=0.0025)


def test_history_range_and_limit():
    seed()
    c = TestClient(main.app)
    r = c.get("/api/history", params={"from": "2026-12-21T10:02:00+00:00", "to": "2026-12-21T10:04:00+00:00"}).json()
    assert [x["uptime_ms"] for x in r] == [120000, 180000, 240000]
    assert len(c.get("/api/history", params={"limit": 2}).json()) == 2
    newest = c.get("/api/history", params={"limit": 2}).json()
    assert newest[-1]["uptime_ms"] == 6 * 60000                  # limit keeps the NEWEST rows
    assert c.get("/api/history?from=2026-12-21T10:05:00+00:00").status_code == 200   # '+' decoded as space
    assert c.get("/api/history?from=banana").status_code == 422


def test_stats_faults_cost():
    seed()
    c = TestClient(main.app)
    s = c.get("/api/stats", params={"from": "2026-12-21T00:00:00+00:00"}).json()
    assert s["readings"] == 7
    assert s["voltage"]["min"] == 185.0
    assert s["fault_count"] == 2                                  # two events, not three FAULT rows
    # increases: .001 + .001 + .001 + (reset -> .0005) + .001 + .001 = 0.0055
    assert abs(s["kwh"] - 0.0055) < 1e-9
    assert abs(s["cost"] - 0.055) < 1e-9                          # tariff 10 per kWh
    faults = c.get("/api/faults").json()
    assert [f["uptime_ms"] for f in faults] == [6 * 60000, 2 * 60000]   # newest first
    assert faults[0]["reasons"][0].startswith("Over-current")
    assert c.get("/api/stats", params={"from": "2030-01-01T00:00:00+00:00"}).json()["voltage"]["avg"] is None


def test_csv_export():
    seed()
    c = TestClient(main.app)
    r = c.get("/api/export.csv")
    lines = r.text.strip().splitlines()
    assert r.headers["content-type"].startswith("text/csv")
    assert lines[0].split(",") == list(main.COLS)
    assert len(lines) == 8


def test_hourly_buckets():
    reset()
    now = main.datetime.now(main.UTC)
    this_hour = now.replace(minute=0, second=0, microsecond=0)
    for i, kwh in enumerate([0.001, 0.002, 0.004]):
        main.save_reading({"voltage": 230.0, "current": 3.0, "power": 690.0, "energy_kwh": kwh, "status": "NORMAL",
                           "uptime_ms": i, "received_at": (this_hour + main.timedelta(seconds=i)).isoformat()})
    data = TestClient(main.app).get("/api/hourly", params={"hours": 3}).json()
    assert len(data) == 3
    assert data[-1]["kwh"] == 0.003            # two increases: .001 + .002
    assert data[0]["kwh"] == 0
    assert TestClient(main.app).get("/api/hourly", params={"hours": 0}).status_code == 422


# ---------- S35 anomaly ----------
def test_anomaly_early_warning():
    reset()
    for i in range(20):
        main.on_message(None, None, Msg({**GOOD, "voltage": 230.0 + (i % 2), "uptime_ms": i}))
    assert main.latest_data["warning"] is None
    main.on_message(None, None, Msg({**GOOD, "voltage": 215.0, "uptime_ms": 99}))   # still NORMAL, but a big jump
    assert main.latest_data["status"] == "NORMAL"
    assert "voltage" in main.latest_data["warning"]


# ---------- S27 limits over MQTT ----------
def test_limits_endpoint():
    published = []
    orig = main.publish_config
    main.publish_config = lambda lim: published.append(lim.model_dump()) or True
    try:
        c = TestClient(main.app)
        ok = c.post("/api/limits", json={"low_voltage": 195, "high_voltage": 255, "max_current": 6})
        assert ok.json()["sent_to_device"] is True
        assert published == [{"low_voltage": 195.0, "high_voltage": 255.0, "max_current": 6.0}]
        assert c.get("/api/limits").json()["max_current"] == 6.0
        bad = c.post("/api/limits", json={"low_voltage": 260, "high_voltage": 250, "max_current": 5})
        assert bad.status_code == 422
        too_much = c.post("/api/limits", json={"low_voltage": 200, "high_voltage": 250, "max_current": 99})
        assert too_much.status_code == 422
    finally:
        main.publish_config = orig
        main.limits.update({"low_voltage": 200.0, "high_voltage": 250.0, "max_current": 5.0})


def test_topics_derived_from_telemetry_topic():
    assert main.TOPIC_CONFIG.endswith("/config")
    assert main.TOPIC_STATUS.endswith("/status")
    assert main.TOPIC_CONFIG.rsplit("/", 1)[0] == main.MQTT_TOPIC.rsplit("/", 1)[0]


if __name__ == "__main__":
    tests = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for t in tests:
        t()
    print(f"all {len(tests)} tests passed")
