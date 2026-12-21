import { useRef, useState } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PALETTE, useThemeName } from "../theme.js";
import { RANGES, downsample } from "../utils.js";

// Each tab = one signal. Reference lines are the SAME limits the firmware uses for faults (S46: editable).
const tabs = (lim) => ({
  power:   { label: "Power",   unit: "W", domain: [0, "auto"], lines: [] },
  voltage: { label: "Voltage", unit: "V", domain: [180, 260],  lines: [{ y: lim.lowV, text: `LOW ${lim.lowV} V` }, { y: lim.highV, text: `HIGH ${lim.highV} V` }] },
  current: { label: "Current", unit: "A", domain: [0, 8],      lines: [{ y: lim.maxA, text: `MAX ${lim.maxA} A` }] },
});

const faultDot = ({ cx, cy, payload, index }) =>
  payload.status === "FAULT" && cx != null
    ? <circle key={index} cx={cx} cy={cy} r={4.5} fill="#f87171" stroke="#080c12" strokeWidth={2} />
    : <g key={index} />;

export default function TrendChart({ data, connected, limits, range, onRange, selected }) {
  const C = PALETTE[useThemeName()];
  const [tab, setTab] = useState("power");
  const cfg = tabs(limits)[tab];

  // S47: freeze the chart while the pointer is on it, so you can read a value without it moving
  const [hover, setHover] = useState(false);
  const frozen = useRef(data);
  if (!hover) frozen.current = data;
  const shown = downsample(hover ? frozen.current : data, 240, selected?.ts);
  const marked = selected && shown.find((p) => p.ts === selected.ts);

  return (
    <section className="chart-card reveal" style={{ "--i": 4 }}>
      <div className="chart-heading">
        <div>
          <p className="eyebrow">REAL-TIME ANALYTICS</p>
          <h2>Live trend</h2>
        </div>
        <div className="tabs" role="tablist" aria-label="Signal">
          {Object.entries(tabs(limits)).map(([key, t]) => (
            <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? "tab on" : "tab"} onClick={() => setTab(key)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="tabs" role="group" aria-label="Time range">
          {Object.entries(RANGES).map(([key, r]) => (
            <button key={key} type="button" aria-pressed={range === key} className={range === key ? "tab on" : "tab"} onClick={() => onRange(key)}>
              {r.label}
            </button>
          ))}
        </div>
        <span className={connected ? "live-label on" : "live-label"}>{hover ? "FROZEN" : connected ? "LIVE" : "OFFLINE"}</span>
      </div>

      <div role="img" aria-label={`${cfg.label} trend over the last ${RANGES[range].label}`}
           onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <ResponsiveContainer width="100%" height={300}>
        <AreaChart data={shown} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={C.primary} stopOpacity={0.35} />
              <stop offset="100%" stopColor={C.primary} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 6" stroke={C.grid} vertical={false} />
          <XAxis dataKey="ts" hide />
          <YAxis stroke={C.tick} tickLine={false} axisLine={false} width={64} domain={cfg.domain}
                 tickFormatter={(v) => `${Math.round(v)}`}
                 tick={{ fontFamily: "JetBrains Mono Variable, monospace", fontSize: 11 }} />
          <Tooltip
            cursor={{ stroke: C.primary, strokeOpacity: 0.35 }}
            formatter={(v) => [`${Number(v).toFixed(2)} ${cfg.unit}`, cfg.label]}
            labelFormatter={(_, payload) => payload?.[0]?.payload.time}
            contentStyle={{ background: C.tipBg, border: `1px solid ${C.tipBorder}`, borderRadius: 12 }}
            labelStyle={{ color: C.tick }}
          />
          {cfg.lines.map((l) => (
            <ReferenceLine key={l.text} y={l.y} stroke={C.danger} strokeDasharray="5 5" strokeOpacity={0.8}
                           label={{ value: l.text, position: "insideTopRight", fill: C.danger, fontSize: 10, fontFamily: "JetBrains Mono Variable, monospace" }} />
          ))}
          {marked && (
            <ReferenceDot x={marked.ts} y={marked[tab]} r={9} fill="none" stroke={C.danger} strokeWidth={2.5} ifOverflow="extendDomain" />
          )}
          <Area key={tab} type="monotone" dataKey={tab} stroke={C.primary} strokeWidth={2.2} fill="url(#trendFill)"
                dot={faultDot} activeDot={{ r: 5, fill: C.primary, stroke: C.dotStroke, strokeWidth: 2 }}
                isAnimationActive={shown.length < 80} animationDuration={700} animationEasing="ease-out" />
        </AreaChart>
      </ResponsiveContainer>
      </div>
      <p className="legend"><i className="lg-dot" /> red dot = fault reading · dashed line = fault limit · hover to freeze</p>
    </section>
  );
}
