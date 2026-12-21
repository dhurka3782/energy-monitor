import { Area, AreaChart, ResponsiveContainer, YAxis } from "recharts";

// Tiny trend line for KPI cards: no axes, no tooltip, no animation (it updates every 2 s).
export default function Sparkline({ data, dataKey, color = "#22d3ee", id }) {
  if (!data?.length) return <div className="spark spark-empty" />;
  return (
    <div className="spark" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`sp-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Area type="monotone" dataKey={dataKey} stroke={color} strokeWidth={1.6}
                fill={`url(#sp-${id})`} isAnimationActive={false} dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
