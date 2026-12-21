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


if __name__ == "__main__":
    test_validate(); test_message_flow_and_api(); print("all tests passed")
