"""Fake ESP32: publishes readings to MQTT so the dashboard works without Wokwi.

Run (from backend/, venv active):  python simulate.py
Options: --host, --port, --topic, --interval (s), --once N (publish N readings and exit)
Uses the same env vars as main.py (MQTT_HOST, MQTT_PORT, MQTT_TOPIC).
"""
import argparse
import json
import math
import os
import random
import time

import paho.mqtt.client as mqtt

LOW_V, HIGH_V, MAX_A = 200.0, 250.0, 5.0  # same limits as firmware/main.cpp


def make_reading(t: float, energy_kwh: float, uptime_ms: int) -> dict:
    """Voltage/current drift like moving pots; every ~60 s a short fault is injected."""
    voltage = 230 + 12 * math.sin(t / 15) + random.uniform(-1, 1)
    current = 3 + 1.2 * math.sin(t / 9) + random.uniform(-0.1, 0.1)
    phase = t % 60
    if 40 <= phase < 46:
        voltage = random.uniform(185, 195)   # under-voltage
    elif 50 <= phase < 56:
        current = random.uniform(5.5, 7.0)   # over-current
    voltage = max(180.0, min(260.0, voltage))
    current = max(0.0, min(8.0, current))
    power = voltage * current
    fault = voltage < LOW_V or voltage > HIGH_V or current > MAX_A
    return {"voltage": round(voltage, 2), "current": round(current, 2), "power": round(power, 2),
            "energy_kwh": round(energy_kwh, 6), "status": "FAULT" if fault else "NORMAL",
            "uptime_ms": uptime_ms}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--host", default=os.getenv("MQTT_HOST", "broker.hivemq.com"))
    ap.add_argument("--port", type=int, default=int(os.getenv("MQTT_PORT", "1883")))
    ap.add_argument("--topic", default=os.getenv("MQTT_TOPIC", "energy-monitor/yuv-968402/telemetry"))
    ap.add_argument("--interval", type=float, default=2.0)
    ap.add_argument("--once", type=int, default=0, help="publish N readings then exit")
    a = ap.parse_args()

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.connect(a.host, a.port)
    client.loop_start()
    print(f"Publishing fake readings to {a.host}:{a.port} {a.topic} every {a.interval}s (Ctrl+C to stop)")

    start, energy, n = time.time(), 0.0, 0
    try:
        while True:
            t = time.time() - start
            r = make_reading(t, energy, int(t * 1000))
            energy += r["power"] / 1000 * a.interval / 3600
            client.publish(a.topic, json.dumps(r))
            print(r)
            n += 1
            if a.once and n >= a.once:
                break
            time.sleep(a.interval)
    except KeyboardInterrupt:
        pass
    client.loop_stop()
    client.disconnect()


if __name__ == "__main__":
    main()
