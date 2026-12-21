import { useState } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Each tab = one signal. Reference lines are the SAME limits the firmware uses for faults.
const TABS = {
  power:   { label: "Power",   unit: "W", domain: [0, "auto"], lines: [] },
  voltage: { label: "Voltage", unit: "V", domain: [180, 260],  lines: [{ y: 200, text: "LOW 200 V" }, { y: 250, text: "HIGH 250 V" }] },
  current: { label: "Current", unit: "A", domain: [0, 8],      lines: [{ y: 5, text: "MAX 5 A" }] },
};

const faultDot = ({ cx, cy, payload, index }) =>
  payload.status === "FAULT" && cx != null
    ? <circle key={index} cx={cx} cy={cy} r={4.5} fill="#f87171" stroke="#080c12" strokeWidth={2} />
    : <g key={index} />;

export default function TrendChart({ data, connected }) {
  const [tab, setTab] = useState("power");
  const cfg = TABS[tab];

  return (
    <section className="chart-card reveal" style={{ "--i": 4 }}>
      <div className="chart-heading">
        <div>
          <p className="eyebrow">REAL-TIME ANALYTICS</p>
          <h2>Live trend</h2>
        </div>
        <div className="tabs" role="tablist" aria-label="Signal">
          {Object.entries(TABS).map(([key, t]) => (
            <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? "tab on" : "tab"} onClick={() => setTab(key)}>
              {t.label}
            </button>
          ))}
        </div>
        <span className={connected ? "live-label on" : "live-label"}>{connected ? "LIVE" : "OFFLINE"}</span>
      </div>

      <ResponsiveContainer width="100%" height={300}>
        <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 6" stroke="rgba(255,255,255,.07)" vertical={false} />
          <XAxis dataKey="time" hide />
          <YAxis stroke="#7a8899" tickLine={false} axisLine={false} width={64} domain={cfg.domain}
                 tickFormatter={(v) => `${Math.round(v)}`}
                 tick={{ fontFamily: "JetBrains Mono Variable, monospace", fontSize: 11 }} />
          <Tooltip
            cursor={{ stroke: "#22d3ee", strokeOpacity: 0.35 }}
            formatter={(v) => [`${Number(v).toFixed(2)} ${cfg.unit}`, cfg.label]}
            contentStyle={{ background: "rgba(18,26,36,.92)", border: "1px solid rgba(255,255,255,.1)", borderRadius: 12 }}
            labelStyle={{ color: "#7a8899" }}
          />
          {cfg.lines.map((l) => (
            <ReferenceLine key={l.text} y={l.y} stroke="#f87171" strokeDasharray="5 5" strokeOpacity={0.7}
                           label={{ value: l.text, position: "insideTopRight", fill: "#f87171", fontSize: 10, fontFamily: "JetBrains Mono Variable, monospace" }} />
          ))}
          <Area key={tab} type="monotone" dataKey={tab} stroke="#22d3ee" strokeWidth={2.2} fill="url(#trendFill)"
                dot={faultDot} activeDot={{ r: 5, fill: "#22d3ee", stroke: "#080c12", strokeWidth: 2 }}
                isAnimationActive animationDuration={700} animationEasing="ease-out" />
        </AreaChart>
      </ResponsiveContainer>
      <p className="legend"><i className="lg-dot" /> red dot = fault reading · dashed line = fault limit</p>
    </section>
  );
}
