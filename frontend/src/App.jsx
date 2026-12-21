import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Zap, AlertTriangle, Wifi, WifiOff, Battery, CircuitBoard, CheckCircle2, Clock, Siren, PlugZap, Pause } from "lucide-react";
import { useAnimatedNumber, spotlight, useStoredState, useTheme } from "./hooks.js";
import { useLiveData } from "./useLiveData.js";
import { apiGet, downloadCsv } from "./api.js";
import { beep, enableNotifications, showNotification } from "./alerts.js";
import { ThemeContext } from "./theme.js";
import Gauge from "./components/Gauge.jsx";
import Sparkline from "./components/Sparkline.jsx";
import TrendChart from "./components/TrendChart.jsx";
import Toasts from "./components/Toasts.jsx";
import Toolbar from "./components/Toolbar.jsx";
import CostCard from "./components/CostCard.jsx";
import LimitsForm from "./components/LimitsForm.jsx";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./App.css";
import { LIMITS, RANGES, faultEvents, faultReasons, formatUptime, fromApiLimits } from "./utils.js";

// KPI card: animated number, safe-range meter, sparkline of the last readings.
function MetricCard({ title, icon: Icon, value, unit, digits, min, max, safeFrom, safeTo, history, dataKey, index }) {
  const shown = useAnimatedNumber(value);
  const pct = value == null ? 0 : Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  const zone = (v) => `${((v - min) / (max - min)) * 100}%`;
  const out = value != null && safeFrom != null && (value < safeFrom || value > safeTo);

  return (
    <article className="metric-card reveal" style={{ "--i": index }} onPointerMove={spotlight}>
      <div className="metric-heading">
        <span>{title}</span>
        <Icon size={18} aria-hidden="true" />
      </div>
      {value == null ? <div className="skeleton sk-value" role="img" aria-label={`${title} loading`} /> : (
        <h2 className="metric-value">
          <span aria-label={`${title} ${shown.toFixed(digits)} ${unit}`}>{shown.toFixed(digits)}</span>
          <small aria-hidden="true">{unit}</small>
        </h2>
      )}
      {max != null ? (
        <div className="meter" aria-hidden="true">
          <i className="safe" style={{ left: zone(safeFrom), width: `calc(${zone(safeTo)} - ${zone(safeFrom)})` }} />
          <b className={out ? "marker out" : "marker"} style={{ left: `${pct}%` }} />
        </div>
      ) : <div className="meter-gap" />}
      <Sparkline data={history} dataKey={dataKey} id={dataKey} color={out ? "#f87171" : "#22d3ee"} />
    </article>
  );
}

function App() {
  const [theme, toggleTheme] = useTheme();
  const [rangeKey, setRangeKey] = useStoredState("em-range", "1m");
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useStoredState("em-sound", false);
  const [notify, setNotify] = useStoredState("em-notify", false);
  const [limits, setLimits] = useState(LIMITS);
  const [selected, setSelected] = useState(null);        // S43: fault point highlighted on the chart
  const [toasts, setToasts] = useState([]);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now());
  const range = RANGES[rangeKey] ? rangeKey : "1m";

  // S41: a NEW fault -> toast + optional sound + optional browser notification
  const limitsRef = useRef(limits);
  limitsRef.current = limits;
  const soundRef = useRef(sound);
  const notifyRef = useRef(notify);
  soundRef.current = sound;
  notifyRef.current = notify;
  const onNewFault = useCallback((reading) => {
    const text = faultReasons(reading, limitsRef.current).join(" · ") || "Fault detected";
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, title: "Fault detected", text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 8000);
    if (soundRef.current) beep();
    if (notifyRef.current) showNotification("Fault detected", text);
  }, []);

  const { data, history, connected, loaded } = useLiveData({ rangeMs: RANGES[range].ms, paused, onNewFault });

  // 1 s ticker so "updated Xs ago" stays honest
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // S46: current limits from the backend
  useEffect(() => { apiGet("/api/limits").then((l) => setLimits(fromApiLimits(l))).catch(() => {}); }, []);

  async function toggleNotify() {
    if (notify) return setNotify(false);
    setNotify((await enableNotifications()) === "granted");
  }
  async function copyJson() {
    if (!data) return;
    await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const fault = data?.status === "FAULT";
  const reasons = faultReasons(data, limits);

  // Summary numbers for the readings we hold in memory
  const stats = useMemo(() => {
    if (!history.length) return { peak: null, avg: null, faults: [] };
    const powers = history.map((h) => h.power);
    return {
      peak: Math.max(...powers),
      avg: powers.reduce((a, b) => a + b, 0) / powers.length,
      faults: faultEvents(history),
    };
  }, [history]);

  const age = data?.received_at ? Math.max(0, Math.round((now - new Date(data.received_at).getTime()) / 1000)) : null;
  const stale = age != null && age > 10;
  const deviceOffline = connected && data && (data.online === false || stale);
  const sparkData = history.slice(-40);
  const peak = useAnimatedNumber(stats.peak);
  const avg = useAnimatedNumber(stats.avg);

  return (
    <ThemeContext.Provider value={theme}>
      <a className="skip-link" href="#main">Skip to dashboard</a>
      <div className="backdrop" aria-hidden="true">
        <span className="blob blob-a" />
        <span className="blob blob-b" />
      </div>
      <Toasts items={toasts} onClose={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />

      <main className="dashboard" id="main">
        <header className="topbar reveal" style={{ "--i": 0 }}>
          <div className="brand">
            <span className="logo" aria-hidden="true"><CircuitBoard size={22} /></span>
            <div>
              <p className="eyebrow">ESP32 · MQTT · FASTAPI</p>
              <h1>Energy <span className="grad">Monitor</span></h1>
            </div>
          </div>
          <div className="top-actions">
            <Toolbar theme={theme} onTheme={toggleTheme} paused={paused} onPause={() => setPaused((p) => !p)}
                     sound={sound} onSound={() => setSound(!sound)} notify={notify} onNotify={toggleNotify}
                     onCsv={() => downloadCsv().catch((e) => alert(`Download failed: ${e.message}`))} onCopy={copyJson} copied={copied} />
            <div className={connected && !deviceOffline ? "connection is-online" : "connection"} role="status">
              <span className="dot" />
              {connected ? <Wifi size={16} aria-hidden="true" /> : <WifiOff size={16} aria-hidden="true" />}
              {!connected ? "Reconnecting…" : deviceOffline ? "Device offline" : paused ? "Paused" : "Live"}
            </div>
          </div>
        </header>

        {/* S42: offline banners */}
        {!connected && (
          <div className="banner banner-bad" role="alert">
            <WifiOff size={18} aria-hidden="true" /> Cannot reach the backend. Retrying every 3 s… Showing the last data we have.
          </div>
        )}
        {deviceOffline && (
          <div className="banner banner-warn" role="alert">
            <PlugZap size={18} aria-hidden="true" /> The ESP32 is offline. Last reading {age}s ago. Check Wokwi / power / Wi-Fi.
          </div>
        )}
        {paused && (
          <div className="banner banner-info" role="status">
            <Pause size={18} aria-hidden="true" /> Live updates paused. Alerts still work. Press play to catch up.
          </div>
        )}

        {/* Status banner */}
        <section
          className={`status-card reveal ${fault ? "status-fault" : data ? "status-ok" : ""}`}
          style={{ "--i": 1 }}
          role="status"
          aria-live="polite"
          aria-label="Device status"
        >
          <div className="status-icon" key={fault ? "f" : "n"} aria-hidden="true">
            {fault ? <AlertTriangle size={28} /> : data ? <CheckCircle2 size={28} /> : <Activity size={28} />}
          </div>
          <div className="status-text">
            <p>DEVICE STATUS</p>
            <h2 className={fault ? "fault" : "normal"}>
              {fault ? "Fault detected" : data ? "System normal" : "Waiting for device"}
            </h2>
            {fault && (
              <ul className="reasons">
                {reasons.map((r) => <li key={r}>{r}</li>)}
              </ul>
            )}
            {data?.warning && !fault && <p className="warning-note">Early warning: {data.warning}</p>}
            {!data && <span className="hint">Start the Wokwi simulator (or <code>python simulate.py</code>) and the backend.</span>}
          </div>
          {data && (
            <div className="chips">
              <span className={stale ? "chip warn" : "chip"}><Clock size={13} aria-hidden="true" /> {age === 0 ? "just now" : `${age}s ago`}</span>
              <span className="chip"><Activity size={13} aria-hidden="true" /> uptime {formatUptime(data.uptime_ms)}</span>
            </div>
          )}
        </section>

        {/* Hero row: gauge + trend */}
        <section className="hero-grid" aria-label="Power and trend">
          <article className="gauge-card reveal" style={{ "--i": 2 }} onPointerMove={spotlight}>
            <Gauge value={data?.power} max={LIMITS.maxW} unit="W" fault={fault} />
            <div className="mini-stats">
              <div><span>Peak</span><strong>{stats.peak == null ? "--" : `${peak.toFixed(0)} W`}</strong></div>
              <div><span>Average</span><strong>{stats.avg == null ? "--" : `${avg.toFixed(0)} W`}</strong></div>
              <div><span>Samples</span><strong>{history.length}</strong></div>
            </div>
          </article>
          <TrendChart data={history} connected={connected} limits={limits} range={range} onRange={setRangeKey}
                      selected={selected && history.find((p) => p.ts === selected)} />
        </section>

        {/* KPI row */}
        <section className="metrics" aria-label="Key readings">
          <MetricCard index={5} title="Voltage" icon={Zap} value={data?.voltage} unit="V" digits={1}
                      min={180} max={260} safeFrom={limits.lowV} safeTo={limits.highV} history={sparkData} dataKey="voltage" />
          <MetricCard index={6} title="Current" icon={Activity} value={data?.current} unit="A" digits={2}
                      min={0} max={8} safeFrom={0} safeTo={limits.maxA} history={sparkData} dataKey="current" />
          <MetricCard index={7} title="Energy" icon={Battery} value={data?.energy_kwh} unit="kWh" digits={6}
                      history={sparkData} dataKey="energy_kwh" />
          <article className="metric-card reveal" style={{ "--i": 8 }} onPointerMove={spotlight}>
            <div className="metric-heading"><span>Fault events</span><Siren size={18} aria-hidden="true" /></div>
            <h2 className={`metric-value ${stats.faults.length ? "fault" : ""}`}>
              {stats.faults.length}<small>in last {RANGES[range].label}</small>
            </h2>
            <div className="meter-gap" />
            <p className="card-note">
              {stats.faults.length ? `Last: ${stats.faults.at(-1).time}` : "All readings within limits"}
            </p>
          </article>
        </section>

        {/* Cost + editable limits */}
        <section className="tools-grid" aria-label="Cost and settings">
          <CostCard />
          <LimitsForm limits={limits} onSaved={setLimits} />
        </section>

        {/* Bottom row: readings + fault log */}
        <section className="bottom-grid" aria-label="Readings and faults">
          <article className="history-card reveal" style={{ "--i": 11 }}>
            <h2>Latest readings</h2>
            <div className="table-wrap">
              <table>
                <caption className="sr-only">The six newest readings</caption>
                <thead>
                  <tr><th scope="col">Time</th><th scope="col">Voltage</th><th scope="col">Current</th><th scope="col">Power</th><th scope="col">Status</th></tr>
                </thead>
                <tbody>
                  {history.slice(-6).reverse().map((item) => (
                    <tr key={item.uptime_ms} className="row-in">
                      <td>{item.time}</td>
                      <td>{Number(item.voltage).toFixed(1)} V</td>
                      <td>{Number(item.current).toFixed(2)} A</td>
                      <td>{Number(item.power).toFixed(1)} W</td>
                      <td>
                        <span className={item.status === "FAULT" ? "fault-tag" : "normal-tag"}>
                          {item.status === "FAULT" ? "▲ FAULT" : "● NORMAL"}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!history.length && (
                    <tr><td colSpan={5} className="empty">{loaded ? "No readings in this range yet" : <span className="skeleton sk-line" />}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </article>

          <article className="log-card reveal" style={{ "--i": 12 }}>
            <h2>Fault log</h2>
            {stats.faults.length === 0 ? (
              <div className="log-empty">
                <CheckCircle2 size={26} aria-hidden="true" />
                <p>No faults recorded</p>
                <span>Move a pot past the limits to test detection.</span>
              </div>
            ) : (
              <ul className="log">
                {stats.faults.slice(-5).reverse().map((f) => (
                  <li key={f.ts} className="row-in">
                    {/* S43: click (or Enter) = highlight this fault on the chart */}
                    <button type="button" className={selected === f.ts ? "log-item on" : "log-item"} aria-pressed={selected === f.ts}
                            onClick={() => setSelected(selected === f.ts ? null : f.ts)}>
                      <AlertTriangle size={16} aria-hidden="true" />
                      <span className="log-text">
                        <strong>{f.time}</strong>
                        <span>{faultReasons(f, limits).join(" · ")}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </section>

        <footer>
          Smart Energy Monitor · ESP32 · Python · React
          <p>Simulation data – not real electrical measurements</p>
        </footer>
      </main>
    </ThemeContext.Provider>
  );
}

export default App;
