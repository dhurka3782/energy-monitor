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
| 1 | ~230 V | ~3 A | NORMAL | off | _to fill_ |
| 2 | < 200 V (e.g. 190) | ~3 A | FAULT | on | _to fill_ |
| 3 | > 250 V (e.g. 260) | ~3 A | FAULT | on | _to fill_ |
| 4 | ~230 V | > 5 A (pot 2 above ~62 %) | FAULT | on | _to fill_ |

Check for each row: Serial monitor, `GET /api/latest`, dashboard banner + fault log.

## Notes
Simulation only: DC power (P = V x I), public MQTT broker, not a real AC energy meter.
