import { useAnimatedNumber } from "../hooks.js";

// 240-degree arc gauge. Progress is drawn with stroke-dasharray, so CSS can animate it.
const CX = 120, CY = 128, R = 98, START = 150, SWEEP = 240;
const polar = (deg) => [CX + R * Math.cos((deg * Math.PI) / 180), CY + R * Math.sin((deg * Math.PI) / 180)];
const [x0, y0] = polar(START);
const [x1, y1] = polar(START + SWEEP);
const ARC = `M ${x0} ${y0} A ${R} ${R} 0 1 1 ${x1} ${y1}`;
const LENGTH = (SWEEP * Math.PI * R) / 180;

export default function Gauge({ value, max, unit, fault }) {
  const shown = useAnimatedNumber(value);
  const pct = value == null ? 0 : Math.min(1, Math.max(0, value / max));
  const id = fault ? "gaugeFault" : "gaugeOk";

  return (
    <div className="gauge">
      <svg viewBox="0 0 240 190" role="img" aria-label={`Power ${value == null ? "unknown" : Math.round(value)} ${unit}, ${Math.round(pct * 100)} percent of maximum`}>
        <defs>
          <linearGradient id="gaugeOk" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#a3e635" />
          </linearGradient>
          <linearGradient id="gaugeFault" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#f87171" />
          </linearGradient>
        </defs>
        <path d={ARC} className="gauge-track" />
        <path
          d={ARC}
          className="gauge-fill"
          stroke={`url(#${id})`}
          strokeDasharray={`${LENGTH * pct} ${LENGTH}`}
        />
        <text x={x0} y={y0 + 22} className="gauge-end" textAnchor="middle">0</text>
        <text x={x1} y={y1 + 22} className="gauge-end" textAnchor="middle">{max}</text>
      </svg>
      <div className="gauge-center">
        <span className="gauge-label">POWER</span>
        <strong>{value == null ? "--" : shown.toFixed(0)}<small>{unit}</small></strong>
        <span className="gauge-pct">{value == null ? "no data" : `${Math.round(pct * 100)}% of max load`}</span>
      </div>
    </div>
  );
}
