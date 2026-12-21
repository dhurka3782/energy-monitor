# Testing

## Automated (backend)
```
cd backend
pip install -r requirements-dev.txt
venv\Scripts\python test_backend.py      # prints "all tests passed"
```
Covers `validate()`, the MQTT message flow, `/api/latest`, `/api/history` and `/ws/live`.

## Manual end-to-end scenarios (S13)
Start order: Wokwi simulator -> `uvicorn main:app --reload` -> `pnpm dev`.
Fault rules: voltage < 200 V or > 250 V, current > 5 A.

| # | Pot 1 (voltage) | Pot 2 (current) | Expected status | LED (GPIO 2) | Result |
|---|-----------------|-----------------|-----------------|--------------|--------|
| 1 | ~230 V | ~3 A | NORMAL | off | PASS (222.71 V / 0.00 A -> NORMAL) |
| 2 | < 200 V (e.g. 190) | ~3 A | FAULT | on | PASS (193.93 V / 0.00 A -> FAULT) |
| 3 | > 250 V (e.g. 260) | ~3 A | FAULT | on | PASS (260.00 V and 252.03 V -> FAULT) |
| 4 | ~230 V | > 5 A (pot 2 above ~62 %) | FAULT | on | PASS (238.96 V / 6.52 A -> FAULT) |

Check for each row: Serial monitor, `GET /api/latest`, dashboard banner + fault log.

Observed on the Wokwi simulator via the Serial log (2026-12-21). Note: wiring needed `esp:D34`/`esp:D35` pin names in `diagram.json`; with `esp:34`/`esp:35` the SIG wires were silently ignored and the ADC read noise.

## Notes
Simulation only: DC power (P = V x I), public MQTT broker, not a real AC energy meter.
