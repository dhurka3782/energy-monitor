# Project rules (Smart Energy Monitor + learning)

This repo is both a portfolio project AND the owner's way of learning Python, C and C++.

## After finishing ANY step (every time we vibe-code)
1. Tick the step in `TODO.md` (`[x]`), add new steps if scope grew.
2. Update the matching section in `learn/` (same ID, e.g. `#s7`). Pages: `learn/c.html`, `learn/cpp.html`, `learn/python.html`; index in `learn/index.html`.
3. Each learn section must contain: **Why we added it**, **Key points**, **Key code** (the important lines + what they do), **Q&A** (`<details>` questions the owner can self-test with), and status badge `done`/`pending`.
4. Keep explanations simple, in plain English (a little Tanglish is fine). Explain *why*, not just *what*.
5. Update the progress counters in `learn/index.html`.

## Language mapping
- C: types, arrays, char buffers, pointers, `snprintf`, ADC math
- C++: objects/classes, libraries, `String`, setup/loop, MQTT client
- Python: venv, FastAPI, callbacks/threads, JSON, async/WebSocket

React notes live in `learn/react.html` (S10+). Pin/diagram images live in `learn/img/` (SVG): add a picture whenever a hardware concept is introduced.

Use **pnpm** (never npm/yarn) for the frontend.
