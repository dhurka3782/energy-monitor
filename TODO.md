# Smart Energy Monitoring & Fault Detection — TODO

Stack: ESP32 (C/C++) → MQTT → Python FastAPI → React dashboard.
Learning notes for every step live in [learn/index.html](learn/index.html) (open in browser).

Legend: `[x]` done · `[ ]` pending · 📘 = learn section (same ID in `learn/*.html`)

## Phase 1 — Embedded firmware (C / C++)
- [x] **Pins** ESP32 pin diagrams, wiring picture, ADC picture — 📘 learn/c.html#pins
- [x] **S1** Wokwi hardware: ESP32 + 2 potentiometers wiring — 📘 learn/c.html#s1
- [x] **S2** Read ADC and convert to voltage/current/power — 📘 learn/c.html#s2
- [x] **S3** Fault detection logic + LED on GPIO 2 — 📘 learn/c.html#s3
- [x] **S4** Energy (kWh) calculation with `millis()` — 📘 learn/cpp.html#s4
- [x] **S1b** PlatformIO + Wokwi VS Code extension setup (`platformio.ini`, `wokwi.toml`, `diagram.json`, build OK) — 📘 learn/cpp.html#s1b
- [x] **S5** Wi-Fi + MQTT publish of JSON telemetry — 📘 learn/cpp.html#s5
- [x] **S5b** Unique topic set (`energy-monitor/yuv-968402/telemetry`) in firmware + backend, `pio run` SUCCESS
- [x] **S5c** (you) F1 → `Wokwi: Start Simulator`; move pots, check Serial + LED

## Phase 2 — Python backend
- [x] **S6** venv + FastAPI skeleton (`/`, `/docs`) — 📘 learn/python.html#s6
- [x] **S7** MQTT subscriber with paho-mqtt (background thread) — 📘 learn/python.html#s7
- [x] **S8** Validate payload, keep history (`deque`), `/api/latest`, `/api/history` — 📘 learn/python.html#s8
- [x] **S9** WebSocket `/ws/live` + CORS — 📘 learn/python.html#s9

- [x] **S9b** (you) Run `uvicorn main:app --reload` with the Wokwi sim running; open http://localhost:8000/api/latest and /docs

## Phase 3 — React dashboard
- [x] **S10** Vite + React setup, install Recharts / lucide-react — 📘 learn/react.html#s10
- [x] **S11** Live cards, status banner, WebSocket reconnect — 📘 learn/react.html#s11
- [x] **S12** Power chart + readings table + dedupe by `uptime_ms` — 📘 learn/react.html#s12

- [x] **S12c** Modern UI redesign: tokens, fonts (pnpm), aurora/grid/grain bg, glass cards, count-up numbers, range meters, fault reasons, reduced-motion — 📘 learn/react.html#s12c
- [x] **S12d** Dashboard v2: power gauge, Power/Voltage/Current tabs with fault-limit lines, KPI sparklines, fault log, "updated Xs ago", mobile fix — 📘 learn/react.html#s12d
- [x] **S12b** (you) `cd frontend && pnpm dev`, open http://localhost:5173

## Phase 4 — Integration & portfolio
- [x] **S13** (fixed diagram.json SIG wires esp:D34/D35; all 4 scenarios PASS)  Run all three together, test scenarios (230 V normal, 190/260 V fault, 6 A fault)
- [x] **S14** README, architecture diagram, `docs/testing.md`
- [x] **S15** Git committed locally (push waiting for your OK: origin = BatteryTwin_AI.git)

## ▶ NEXT UP (analysis, 2026-12-21)
Code for S1–S12 is finished. Nothing new to write until the three "(you)" runs below are done, because they prove the pipeline works end-to-end. Do them in this order:

1. [x] **S5b** Topic made unique in both `firmware/main.cpp` and `backend/main.py`; firmware builds. Remaining: **S5c** start the Wokwi simulator.
2. [x] **S9b** Backend: `cd backend; venv\Scripts\activate; uvicorn main:app --reload`. Check `/api/latest` returns real data (not `WAITING`) while Wokwi runs.
3. [x] **S12b** Frontend: `cd frontend; pnpm dev`, open http://localhost:5173, status should say Connected.
4. [x] **S13** Walk the test scenarios (pot settings → expected result) and record them for `docs/testing.md`:
   - ~230 V, ~3 A → NORMAL (LED off)
   - voltage < 200 V → FAULT; voltage > 250 V → FAULT
   - current > 5 A → FAULT (pot 2 above ~62 %)

Then finish Phase 4 (S14 → S15), and optionally pick from the polish list below.

## Already done but not tracked (found during analysis)
- [x] **S9t** `backend/test_backend.py` + `requirements-dev.txt` — `validate()`, MQTT message flow, REST + WebSocket tests. Ran it: *all tests passed*.
- [x] **S9t-learn** "Testing the backend" section in `learn/python.html#s9t` + row in `learn/index.html` — 📘 learn/python.html#s9t

## Gaps to close in S14 / S15
- [x] README: architecture diagram, JSON payload, run commands for all 3 parts, troubleshooting, tests, disclaimer, dashboard screenshot (`docs/dashboard.png`).
- [x] `docs/testing.md` created with the S13 scenario table (Result column to fill after running).
- [x] `httpx` removed from `backend/requirements.txt` (already in `requirements-dev.txt`).
- [x] `.gitignore` already covers `dist/`, `.env`, `.vscode/`.
- [x] Git commit done; push pending confirmation of the remote repo.

## Optional polish (after S15, good for portfolio)
- [x] Fault counter / "last fault at" on the dashboard (already in the Fault events card).
- [x] Add `127.0.0.1:5173` to CORS origins in `backend/main.py` (only `localhost:5173` allowed now).
- [x] Make `HOST` in `frontend/src/App.jsx` configurable via `import.meta.env.VITE_API_HOST`.
- [x] Persist history (SQLite, `backend/energy.db`) so data survives backend restarts (now it is in-memory `deque`, max 100).
- [x] Push WebSocket only on new reading instead of resending every 1 s.
- [x] Private MQTT broker config (`docker-compose.yml` + `broker/mosquitto.conf`; not testable from Wokwi) instead of public HiveMQ.

## Notes
- Public MQTT broker = anyone can read the topic. Keep a unique topic, no sensitive data.
- Simulated DC power (P = V×I). Not a real AC energy meter.
