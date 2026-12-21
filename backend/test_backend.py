"""Run: venv\\Scripts\\python test_backend.py"""
import json
import os
os.environ["DB_PATH"] = ":memory:"  # never touch the real energy.db
from fastapi.testclient import TestClient
import main

GOOD = {"voltage": 230.0, "current": 3.0, "power": 690.0,
        "energy_kwh": 0.0001, "status": "NORMAL", "uptime_ms": 2000}


class Msg:
    def __init__(self, data):
        self.payload = data if isinstance(data, bytes) else json.dumps(data).encode()


def test_validate():
    assert main.validate(GOOD)["voltage"] == 230.0
    assert main.validate({**GOOD, "status": "BOOM"}) is None
    assert main.validate({k: v for k, v in GOOD.items() if k != "power"}) is None
    assert main.validate({**GOOD, "voltage": "abc"}) is None


def test_message_flow_and_api():
    main.history.clear(); main.latest_data.clear()
    main.on_message(None, None, Msg(GOOD))
    main.on_message(None, None, Msg(b"not json"))
    c = TestClient(main.app)  # no 'with': skips lifespan, so no real MQTT connection
    assert c.get("/api/latest").json()["status"] == "NORMAL"
    assert len(c.get("/api/history").json()) == 1
    with c.websocket_connect("/ws/live") as ws:
        assert ws.receive_json()["voltage"] == 230.0


def test_simulator_readings_are_valid():
    import simulate
    seen = set()
    for t in range(0, 120):  # two full fault cycles
        r = simulate.make_reading(t, 0.001, t * 1000)
        assert main.validate(r) is not None
        seen.add(r["status"])
    assert seen == {"NORMAL", "FAULT"}


def test_api_key(monkeypatch=None):
    main.API_KEY = "secret"
    try:
        c = TestClient(main.app)
        assert c.get("/api/latest").status_code == 401
        assert c.get("/api/latest", headers={"X-API-Key": "wrong"}).status_code == 401
        assert c.get("/api/latest", headers={"X-API-Key": "secret"}).status_code == 200
        assert c.get("/").status_code == 200  # health/root stays open
        try:
            with c.websocket_connect("/ws/live") as ws:
                ws.receive_json()
            assert False, "websocket without key must be rejected"
        except Exception as e:
            assert "AssertionError" not in type(e).__name__
        with c.websocket_connect("/ws/live?api_key=secret") as ws:
            assert "status" in ws.receive_json()
    finally:
        main.API_KEY = ""


def test_fault_alert_only_on_change():
    sent = []
    orig = (main.send_telegram, main.TELEGRAM_BOT_TOKEN, main.TELEGRAM_CHAT_ID)
    main.send_telegram, main.TELEGRAM_BOT_TOKEN, main.TELEGRAM_CHAT_ID = sent.append, "t", "c"
    try:
        main.latest_data.clear()
        main.on_message(None, None, Msg(GOOD))                            # NORMAL
        bad = {**GOOD, "status": "FAULT", "voltage": 190.0}
        main.on_message(None, None, Msg(bad))                             # NORMAL -> FAULT: alert
        main.on_message(None, None, Msg({**bad, "uptime_ms": 4000}))      # still FAULT: no alert
        import time; time.sleep(0.3)                                      # alert runs in a thread
        assert len(sent) == 1 and "190" in sent[0]
    finally:
        main.send_telegram, main.TELEGRAM_BOT_TOKEN, main.TELEGRAM_CHAT_ID = orig


def test_demo_mode_fills_data():
    import threading
    main.history.clear(); main.latest_data.clear()
    stop = threading.Event()
    real_wait = stop.wait
    stop.wait = lambda t: False if not main.latest_data else True  # run exactly one loop pass
    main.demo_loop(stop)
    assert main.latest_data["status"] in ("NORMAL", "FAULT")


def test_validate_edge_cases():
    assert main.validate([1, 2]) is None
    assert main.validate({**GOOD, "uptime_ms": None}) is None
    assert main.validate({**GOOD, "voltage": "230"})["voltage"] == 230.0   # numeric string is accepted
    assert main.validate({**GOOD, "status": "fault"}) is None             # case-sensitive


def test_cors_origins_default():
    assert "http://localhost:5173" in main.CORS_ORIGINS


if __name__ == "__main__":
    test_validate(); test_message_flow_and_api(); test_simulator_readings_are_valid()
    test_api_key(); test_fault_alert_only_on_change(); test_demo_mode_fills_data()
    test_validate_edge_cases(); test_cors_origins_default()
    print("all tests passed")
