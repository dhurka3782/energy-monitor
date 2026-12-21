// Same limits as firmware/main.cpp, so the UI can explain WHY a fault happened.
export const LIMITS = { lowV: 200, highV: 250, maxA: 5, maxW: 2080 };

export const toPoint = (item) => ({
  ...item,
  time: new Date(item.received_at ?? Date.now()).toLocaleTimeString(),
});

export function faultReasons(d) {
  if (!d || d.status !== "FAULT") return [];
  const reasons = [];
  if (d.voltage < LIMITS.lowV) reasons.push(`Under-voltage ${Number(d.voltage).toFixed(1)} V (min ${LIMITS.lowV})`);
  if (d.voltage > LIMITS.highV) reasons.push(`Over-voltage ${Number(d.voltage).toFixed(1)} V (max ${LIMITS.highV})`);
  if (d.current > LIMITS.maxA) reasons.push(`Over-current ${Number(d.current).toFixed(2)} A (max ${LIMITS.maxA})`);
  return reasons;
}

export function formatUptime(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`;
}
