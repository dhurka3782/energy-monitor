// Same limits as firmware/main.cpp, so the UI can explain WHY a fault happened.
export const LIMITS = { lowV: 200, highV: 250, maxA: 5, maxW: 2080 };

export const toPoint = (item) => {
  const date = new Date(item.received_at ?? Date.now());
  return { ...item, ts: date.getTime(), time: date.toLocaleTimeString() };
};

export function faultReasons(d, lim = LIMITS) {
  if (!d || d.status !== "FAULT") return [];
  const reasons = [];
  if (d.voltage < lim.lowV) reasons.push(`Under-voltage ${Number(d.voltage).toFixed(1)} V (min ${lim.lowV})`);
  if (d.voltage > lim.highV) reasons.push(`Over-voltage ${Number(d.voltage).toFixed(1)} V (max ${lim.highV})`);
  if (d.current > lim.maxA) reasons.push(`Over-current ${Number(d.current).toFixed(2)} A (max ${lim.maxA})`);
  return reasons;
}

// ---- S40: chart time ranges ----
export const RANGES = {
  "1m": { label: "1 min", ms: 60_000 },
  "5m": { label: "5 min", ms: 300_000 },
  "1h": { label: "1 hour", ms: 3_600_000 },
};

// Keep only points newer than the window.
export const trimToWindow = (points, windowMs, now = Date.now()) => points.filter((p) => p.ts >= now - windowMs);

// Draw at most `max` points (1 h = 1800 readings is too many for an SVG chart). Always keeps faults,
// the newest point and the `keepTs` point (the one the user clicked).
export function downsample(points, max = 240, keepTs = null) {
  if (points.length <= max) return points;
  const step = Math.ceil(points.length / max);
  return points.filter((p, i) => i % step === 0 || i === points.length - 1 || p.status === "FAULT" || p.ts === keepTs);
}

// ---- S43: one event per fault (not one per FAULT reading) ----
export function faultEvents(points) {
  const events = [];
  let previous = "NORMAL";
  for (const p of points) {
    if (p.status === "FAULT" && previous !== "FAULT") events.push(p);
    previous = p.status;
  }
  return events;
}

// ---- S46: same rules as the backend (and the firmware) ----
export function validateLimits({ lowV, highV, maxA }) {
  const nums = [lowV, highV, maxA];
  if (nums.some((n) => typeof n !== "number" || Number.isNaN(n))) return "Enter numbers in all fields";
  if (lowV < 100 || highV > 300) return "Voltage must be between 100 and 300 V";
  if (lowV >= highV) return "Low voltage must be below high voltage";
  if (maxA <= 0 || maxA > 20) return "Max current must be above 0 and at most 20 A";
  return null;
}

export const fromApiLimits = (l) => ({ lowV: l.low_voltage, highV: l.high_voltage, maxA: l.max_current });
export const toApiLimits = (l) => ({ low_voltage: l.lowV, high_voltage: l.highV, max_current: l.maxA });

export const formatMoney = (value, currency) => `${currency ?? ""} ${Number(value).toFixed(2)}`.trim();

export function formatUptime(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`;
}
