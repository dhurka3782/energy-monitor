import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Coins } from "lucide-react";
import { apiGet } from "../api.js";
import { useAnimatedNumber } from "../hooks.js";
import { PALETTE, useThemeName } from "../theme.js";
import { formatMoney } from "../utils.js";

// S45: cost today (kWh x tariff, computed by the backend) + kWh per hour bars.
export default function CostCard() {
  const C = PALETTE[useThemeName()];
  const [stats, setStats] = useState(null);
  const [hourly, setHourly] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const load = () => {
      apiGet("/api/stats").then((s) => { setStats(s); setError(false); }).catch(() => setError(true));
      apiGet("/api/hourly?hours=12").then(setHourly).catch(() => setError(true));
    };
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, []);

  const cost = useAnimatedNumber(stats?.cost);
  const bars = (hourly ?? []).map((h) => ({ label: new Date(h.hour).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), kwh: h.kwh }));

  return (
    <article className="tool-card reveal" style={{ "--i": 9 }} aria-labelledby="cost-title">
      <div className="metric-heading"><h2 id="cost-title">Cost today</h2><Coins size={18} /></div>
      {error && !stats ? <p className="card-note">Stats unavailable (backend offline?)</p> : !stats ? (
        <div className="skeleton sk-value" aria-label="Loading cost" />
      ) : (
        <>
          <p className="big-number">{formatMoney(cost, stats.currency)}</p>
          <p className="card-note">{stats.kwh.toFixed(4)} kWh x {stats.tariff_per_kwh} per kWh · {stats.fault_count} fault{stats.fault_count === 1 ? "" : "s"} today</p>
        </>
      )}
      <p className="eyebrow">kWh per hour, last 12 h</p>
      <div role="img" aria-label="Bar chart of energy used per hour over the last 12 hours">
        {hourly ? (
          <ResponsiveContainer width="100%" height={150}>
            <BarChart data={bars} margin={{ top: 6, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 6" stroke={C.grid} vertical={false} />
              <XAxis dataKey="label" stroke={C.tick} tickLine={false} axisLine={false} interval="preserveStartEnd" tick={{ fontSize: 10 }} />
              <YAxis stroke={C.tick} tickLine={false} axisLine={false} width={44} tick={{ fontSize: 10 }} tickFormatter={(v) => v.toFixed(3)} />
              <Tooltip formatter={(v) => [`${Number(v).toFixed(5)} kWh`, "Energy"]} cursor={{ fill: C.grid }}
                       contentStyle={{ background: C.tipBg, border: `1px solid ${C.tipBorder}`, borderRadius: 12 }} />
              <Bar dataKey="kwh" fill={C.bar} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        ) : <div className="skeleton sk-chart" />}
      </div>
    </article>
  );
}
