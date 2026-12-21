import { useEffect, useMemo, useState } from "react";
import { Activity, Zap, AlertTriangle, Wifi, WifiOff, Battery, CircuitBoard, CheckCircle2, Clock, Siren } from "lucide-react";
import { useAnimatedNumber, spotlight } from "./hooks.js";
import Gauge from "./components/Gauge.jsx";
import Sparkline from "./components/Sparkline.jsx";
import TrendChart from "./components/TrendChart.jsx";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./App.css";

const HOST = import.meta.env.VITE_API_HOST || "localhost:8000";
const API = `http://${HOST}`;
const WS_URL = `ws://${HOST}/ws/live`;
const MAX_POINTS = 40;

// Same limits as firmware/main.cpp, so the UI can explain WHY a fault happened.
const LIMITS = { lowV: 200, highV: 250, maxA: 5, maxW: 2080 };

const toPoint = (item) => ({
  ...item,
  time: new Date(item.received_at ?? Date.now()).toLocaleTimeString(),
});

function faultReasons(d) {
  if (!d || d.status !== "FAULT") return [];
  const reasons = [];
  if (d.voltage < LIMITS.lowV) reasons.push(`Under-voltage ${Number(d.voltage).toFixed(1)} V (min ${LIMITS.lowV})`);
  if (d.voltage > LIMITS.highV) reasons.push(`Over-voltage ${Number(d.voltage).toFixed(1)} V (max ${LIMITS.highV})`);
  if (d.current > LIMITS.maxA) reasons.push(`Over-current ${Number(d.current).toFixed(2)} A (max ${LIMITS.maxA})`);
  return reasons;
}

function formatUptime(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`;
}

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
        <Icon size={18} />
      </div>
      <h2 className="metric-value">
        {value == null ? "--" : shown.toFixed(digits)}
        <small>{unit}</small>
      </h2>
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
  const [data, setData] = useState(null);
  const [history, setHistory] = useState([]);
  const [connected, setConnected] = useState(false);
  const [now, setNow] = useState(Date.now());

  // 1 s ticker so "updated Xs ago" stays honest
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    // S10: load the readings the backend already has
    fetch(`${API}/api/history`)
      .then((res) => res.json())
      .then((items) => setHistory(items.slice(-MAX_POINTS).map(toPoint)))
      .catch(console.error);

    let socket;
    let retryTimer;
    let stopped = false;

    // S11: live WebSocket with automatic reconnect
    function connect() {
      socket = new WebSocket(WS_URL);
      socket.onopen = () => setConnected(true);

      socket.onmessage = (event) => {
        const incoming = JSON.parse(event.data);
        if (incoming.status === "WAITING") return;
        setData(incoming);

        // S12: backend resends the same reading every 1 s; ESP32 sends every 2 s.
        setHistory((previous) => {
          if (previous.at(-1)?.uptime_ms === incoming.uptime_ms) return previous;
          return [...previous.slice(-(MAX_POINTS - 1)), toPoint(incoming)];
        });
      };

      socket.onclose = () => {
        setConnected(false);
        if (!stopped) retryTimer = setTimeout(connect, 3000);
      };
      socket.onerror = () => socket.close();
    }

    connect();
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      socket?.close();
    };
  }, []);

  const fault = data?.status === "FAULT";
  const reasons = faultReasons(data);

  // Summary numbers for the readings we hold in memory
  const stats = useMemo(() => {
    if (!history.length) return { peak: null, avg: null, faults: [] };
    const powers = history.map((h) => h.power);
    return {
      peak: Math.max(...powers),
      avg: powers.reduce((a, b) => a + b, 0) / powers.length,
      faults: history.filter((h) => h.status === "FAULT"),
    };
  }, [history]);

  const age = data?.received_at ? Math.max(0, Math.round((now - new Date(data.received_at).getTime()) / 1000)) : null;
  const stale = age != null && age > 10;
  const peak = useAnimatedNumber(stats.peak);
  const avg = useAnimatedNumber(stats.avg);

  return (
    <>
      <div className="backdrop" aria-hidden="true">
        <span className="blob blob-a" />
        <span className="blob blob-b" />
      </div>

      <main className="dashboard">
        <header className="topbar reveal" style={{ "--i": 0 }}>
          <div className="brand">
            <span className="logo"><CircuitBoard size={22} /></span>
            <div>
              <p className="eyebrow">ESP32 · MQTT · FASTAPI</p>
              <h1>Energy <span className="grad">Monitor</span></h1>
            </div>
          </div>
          <div className={connected && !stale ? "connection is-online" : "connection"} role="status">
            <span className="dot" />
            {connected ? <Wifi size={16} /> : <WifiOff size={16} />}
            {!connected ? "Reconnecting…" : stale ? "No new data" : "Live"}
          </div>
        </header>

        {/* Status banner */}
        <section
          className={`status-card reveal ${fault ? "status-fault" : data ? "status-ok" : ""}`}
          style={{ "--i": 1 }}
          role="status"
          aria-live="polite"
        >
          <div className="status-icon" key={fault ? "f" : "n"}>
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
            {!data && <span className="hint">Start the Wokwi simulator and the backend.</span>}
          </div>
          {data && (
            <div className="chips">
              <span className={stale ? "chip warn" : "chip"}><Clock size={13} /> {age === 0 ? "just now" : `${age}s ago`}</span>
              <span className="chip"><Activity size={13} /> uptime {formatUptime(data.uptime_ms)}</span>
            </div>
          )}
        </section>

        {/* Hero row: gauge + trend */}
        <section className="hero-grid">
          <article className="gauge-card reveal" style={{ "--i": 2 }} onPointerMove={spotlight}>
            <Gauge value={data?.power} max={LIMITS.maxW} unit="W" fault={fault} />
            <div className="mini-stats">
              <div><span>Peak</span><strong>{stats.peak == null ? "--" : `${peak.toFixed(0)} W`}</strong></div>
              <div><span>Average</span><strong>{stats.avg == null ? "--" : `${avg.toFixed(0)} W`}</strong></div>
              <div><span>Samples</span><strong>{history.length}</strong></div>
            </div>
          </article>
          <TrendChart data={history} connected={connected} />
        </section>

        {/* KPI row */}
        <section className="metrics">
          <MetricCard index={5} title="Voltage" icon={Zap} value={data?.voltage} unit="V" digits={1}
                      min={180} max={260} safeFrom={LIMITS.lowV} safeTo={LIMITS.highV} history={history} dataKey="voltage" />
          <MetricCard index={6} title="Current" icon={Activity} value={data?.current} unit="A" digits={2}
                      min={0} max={8} safeFrom={0} safeTo={LIMITS.maxA} history={history} dataKey="current" />
          <MetricCard index={7} title="Energy" icon={Battery} value={data?.energy_kwh} unit="kWh" digits={6}
                      history={history} dataKey="energy_kwh" />
          <article className="metric-card reveal" style={{ "--i": 8 }} onPointerMove={spotlight}>
            <div className="metric-heading"><span>Fault events</span><Siren size={18} /></div>
            <h2 className={`metric-value ${stats.faults.length ? "fault" : ""}`}>
              {stats.faults.length}<small>in last {history.length}</small>
            </h2>
            <div className="meter-gap" />
            <p className="card-note">
              {stats.faults.length ? `Last: ${stats.faults.at(-1).time}` : "All readings within limits"}
            </p>
          </article>
        </section>

        {/* Bottom row: readings + fault log */}
        <section className="bottom-grid">
          <article className="history-card reveal" style={{ "--i": 9 }}>
            <h2>Latest readings</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Time</th><th>Voltage</th><th>Current</th><th>Power</th><th>Status</th></tr>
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
                  {!history.length && <tr><td colSpan={5} className="empty">No readings yet</td></tr>}
                </tbody>
              </table>
            </div>
          </article>

          <article className="log-card reveal" style={{ "--i": 10 }}>
            <h2>Fault log</h2>
            {stats.faults.length === 0 ? (
              <div className="log-empty">
                <CheckCircle2 size={26} />
                <p>No faults recorded</p>
                <span>Move a pot past the limits to test detection.</span>
              </div>
            ) : (
              <ul className="log">
                {stats.faults.slice(-5).reverse().map((f) => (
                  <li key={f.uptime_ms} className="row-in">
                    <AlertTriangle size={16} />
                    <div>
                      <strong>{f.time}</strong>
                      <span>{faultReasons(f).join(" · ")}</span>
                    </div>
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
    </>
  );
}

export default App;
