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

## Phase 5 — LinkedIn / portfolio boost (added 2026-12-21)
Priority order. Each step also gets a learn section (CLAUDE.md rule).
- [x] **S16** Demo GIF at the top of README: `docs/demo.gif` (4.5 MB), `docs/demo.mp4` (28 s, 2.5x sped up, 1.1 MB, for LinkedIn), screenshots `docs/shot-*.png`
- [x] **S17** GitHub Actions CI: backend tests + `pnpm build`, badge in README (turns green after first push, S15b) — 📘 learn/python.html#s17
- [x] **S18** `backend/simulate.py`: publishes fake readings to MQTT so the dashboard works without Wokwi (verified through the HiveMQ broker, test added) — 📘 learn/python.html#s18
- [x] **S19** Docker: `docker compose up` runs backend + frontend + Mosquitto together — compose written, `compose config` OK; `docker compose --profile sim up --build` ran OK on 2026-12-22 (broker + backend MQTT connected + simulator FAULT cycles + nginx frontend up) — 📘 learn/python.html#s19
- [ ] **S20** (DEFERRED: first LinkedIn post goes without a live link; do it later) (code done: `DEMO_MODE=1`, `CORS_ORIGINS`, `VITE_API_TLS`; (you) create Render + Vercel accounts and deploy — 📘 learn/python.html#s20) Deploy: backend (Render/Railway) + frontend (Vercel), "demo data mode" for the live link, link in README
- [x] **S21** More tests: backend edge cases + frontend tests (Vitest) — 7 Vitest + new backend edge tests, CI runs both — 📘 learn/python.html#s21
- [x] **S22** Fault alerts (Telegram or email) when status turns FAULT — Telegram, set `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` (you); tested with fake sender — 📘 learn/python.html#s22
- [x] **S23** API key auth on the backend REST/WebSocket — `API_KEY` env, `X-API-Key` / `?api_key=` — 📘 learn/python.html#s23
- [ ] **S24** Real hardware photo/video (real ESP32 + pots) for the README, if hardware is available
- [ ] **S25** LinkedIn post: title, GIF, 3 bullets, bug story (floating ADC pin), "simulation only" honesty, GitHub link
- [x] **S15b** Pushed to GitHub (`energy-monitor-app` branch tracks `origin`, nothing ahead). Optional: rename repo from `BatteryTwin_AI` (then update CI badge URL)
- [x] **S15c** Project pushed to its own repo `dhurka3782/energy-monitor` (remote `portfolio`, branch `main`); CI badge points there
- [x] **S14b** README redesigned: badges, demo, feature table, Mermaid diagram, quick start
- [x] **S14c** `overview.md`: tech stack, data flow, each part explained, limitations
- [ ] **S51** Refactor `backend/main.py` into modules/routers (listed in README Roadmap)
- [x] **S19b** `docs/docker.md`: clean Docker setup guide (includes "After Ctrl+C" cleanup). (you) run the verify checklist at its end
- [ ] **S19c** (you) After the Ctrl+C: `docker compose --profile sim down`, then `docker compose --profile sim up --build` once more so the LKR change is live, tick the checklist in docs/docker.md section 8
- [x] **S36b** Currency default changed INR -> LKR, tariff 30/kWh (flat, user sets real CEB rate via `TARIFF_PER_KWH`)

## Phase 6 — Code features to implement (added 2026-12-21)
**Firmware (C/C++)**
- [x] **S26** Non-blocking Wi-Fi/MQTT auto-reconnect in `loop()`; `pio run` SUCCESS. (you) test in Wokwi: stop the broker/network, LED must still follow the pots — 📘 learn/cpp.html#s26
- [x] **S27** Configurable fault limits: backend sends new limits over an MQTT `.../config` topic, ESP32 subscribes — `/api/limits` POST publishes retained config; firmware validates (you: test in Wokwi) — 📘 learn/cpp.html#s27
- [x] **S28** Moving average / noise filter on ADC readings — 10-sample ring-buffer average — 📘 learn/cpp.html#s28
- [x] **S29** Fault hysteresis (avoid FAULT/NORMAL flicker near the limit) — enter at limit, leave 3 V / 0.2 A inside — 📘 learn/cpp.html#s29
- [x] **S30** Buzzer or 2nd LED (warning vs fault) + MQTT last-will "device offline" message — yellow warning LED on GPIO 4 (diagram.json) + MQTT last-will; buzzer skipped — 📘 learn/cpp.html#s30

**Backend (Python)**
- [x] **S31** Device offline detection (no data for N s) exposed in `/api/status` and WebSocket — `/api/status`, `online` in WebSocket — 📘 learn/python.html#s31
- [x] **S32** `/api/stats` (min/max/avg, kWh today, fault count) and `/api/faults` endpoints — `/api/stats`, `/api/faults` — 📘 learn/python.html#s32
- [x] **S33** Query history by range from SQLite (`/api/history?from=&to=&limit=`) — `/api/history?from=&to=&limit=` from SQLite — 📘 learn/python.html#s33
- [x] **S34** CSV export `/api/export.csv` — `/api/export.csv` — 📘 learn/python.html#s34
- [x] **S35** Anomaly detection (z-score or rolling mean) for early warning before a hard fault — z-score `warning` field — 📘 learn/python.html#s35
- [x] **S36** Cost estimate (kWh x tariff, tariff from env var) — tariff via `TARIFF_PER_KWH` (in `/api/stats`) — 📘 learn/python.html#s36
- [x] **S37** Structured logging, `/health` endpoint, settings via `pydantic-settings` — logging, `/health`, `pydantic-settings` — 📘 learn/python.html#s37
- [x] **S38** Type hints everywhere + `ruff` lint in CI — type hints, `ruff` in CI — 📘 learn/python.html#s38

## Phase 7 — Dashboard UI enhancements (added 2026-12-21)
- [x] **S39** Light/dark theme toggle (remember choice in `localStorage`) — toggle + localStorage + no-flash script — 📘 learn/react.html#s39
- [x] **S40** Time-range selector for the chart (1 min / 5 min / 1 h) using the history API — 1 min / 5 min / 1 h via `/api/history`, downsampling — 📘 learn/react.html#s40
- [x] **S41** Toast + optional sound alert on a new FAULT; browser notification — toast, optional beep and notification — 📘 learn/react.html#s41
- [x] **S42** Offline banner and skeleton loaders (instead of empty cards while waiting) — backend-down and ESP32-offline banners, skeletons — 📘 learn/react.html#s42
- [x] **S43** Click a fault row to highlight that point on the chart — fault log buttons -> red ring on chart — 📘 learn/react.html#s43
- [x] **S44** Download CSV button and "copy latest JSON" button — CSV via fetch+blob, copy JSON — 📘 learn/react.html#s44
- [x] **S45** Cost card (kWh x tariff) and kWh-per-hour bar chart — `CostCard` + new `/api/hourly` — 📘 learn/react.html#s45
- [x] **S46** Editable fault limits form (sends to backend, ties to S27) — `LimitsForm` -> `POST /api/limits` — 📘 learn/react.html#s46
- [x] **S47** Pause/resume live updates and freeze chart on hover — pause (alerts keep working) + hover freeze — 📘 learn/react.html#s47
- [x] **S48** Accessibility pass (aria labels, keyboard focus, contrast) + Lighthouse score screenshot for README — Lighthouse a11y 100 / best-practices 100 / perf 91-100 / SEO 91 — 📘 learn/react.html#s48
- [x] **S49** Mobile layout polish and PWA (installable, offline shell) — manifest + service worker + 44 px touch targets — 📘 learn/react.html#s49
- [ ] **S50** (not started: needs a topic scheme + DB `device` column + `?device=` on every endpoint, decide first) Multi-device support: device selector (topic per device) for a more "real" product feel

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
