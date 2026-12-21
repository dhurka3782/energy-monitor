import { describe, expect, it } from "vitest";
import {
  RANGES, downsample, faultEvents, faultReasons, formatMoney, formatUptime, fromApiLimits, toApiLimits, toPoint, trimToWindow, validateLimits,
} from "./utils.js";

describe("faultReasons", () => {
  it("is empty for NORMAL or missing data", () => {
    expect(faultReasons(null)).toEqual([]);
    expect(faultReasons({ status: "NORMAL", voltage: 230, current: 3 })).toEqual([]);
  });
  it("explains under-voltage", () => {
    const r = faultReasons({ status: "FAULT", voltage: 190, current: 3 });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/Under-voltage 190\.0 V/);
  });
  it("lists every broken limit", () => {
    const r = faultReasons({ status: "FAULT", voltage: 260, current: 6 });
    expect(r.map((x) => x.split(" ")[0])).toEqual(["Over-voltage", "Over-current"]);
  });
});

describe("formatUptime", () => {
  it.each([[5000, "5s"], [65000, "1m 5s"], [3720000, "1h 2m"]])("%i ms -> %s", (ms, text) => {
    expect(formatUptime(ms)).toBe(text);
  });
});

describe("toPoint", () => {
  it("adds a time label and keeps the data", () => {
    const p = toPoint({ voltage: 230, received_at: "2026-12-21T10:00:00Z" });
    expect(p.voltage).toBe(230);
    expect(typeof p.time).toBe("string");
  });
});

describe("S40 ranges", () => {
  it("has 1 min, 5 min and 1 hour", () => {
    expect(Object.keys(RANGES)).toEqual(["1m", "5m", "1h"]);
    expect(RANGES["1h"].ms).toBe(3_600_000);
  });
  it("trimToWindow drops old points", () => {
    const pts = [{ ts: 1000 }, { ts: 50_000 }, { ts: 99_000 }];
    expect(trimToWindow(pts, 60_000, 100_000).map((p) => p.ts)).toEqual([50_000, 99_000]);
  });
  it("downsample keeps faults, the newest and the selected point", () => {
    const pts = Array.from({ length: 1000 }, (_, i) => ({ ts: i, status: i === 501 ? "FAULT" : "NORMAL" }));
    const out = downsample(pts, 100, 777);
    expect(out.length).toBeLessThan(200);
    expect(out.some((p) => p.ts === 501)).toBe(true);
    expect(out.some((p) => p.ts === 777)).toBe(true);
    expect(out.at(-1).ts).toBe(999);
    expect(downsample(pts.slice(0, 50), 100)).toHaveLength(50);
  });
});

describe("S43 faultEvents", () => {
  it("counts one event per fault, not per reading", () => {
    const s = ["NORMAL", "FAULT", "FAULT", "NORMAL", "FAULT"].map((status, ts) => ({ status, ts }));
    expect(faultEvents(s).map((e) => e.ts)).toEqual([1, 4]);
  });
  it("counts a fault that is already active at the start", () => {
    expect(faultEvents([{ status: "FAULT", ts: 0 }])).toHaveLength(1);
  });
});

describe("S46 limits", () => {
  const ok = { lowV: 200, highV: 250, maxA: 5 };
  it("accepts valid limits", () => expect(validateLimits(ok)).toBeNull());
  it.each([
    [{ ...ok, lowV: 260 }, /below/],
    [{ ...ok, lowV: 50 }, /between/],
    [{ ...ok, highV: 400 }, /between/],
    [{ ...ok, maxA: 0 }, /current/],
    [{ ...ok, maxA: 25 }, /current/],
    [{ ...ok, maxA: NaN }, /numbers/],
  ])("rejects %j", (limits, message) => expect(validateLimits(limits)).toMatch(message));
  it("converts to and from the API names", () => {
    expect(fromApiLimits(toApiLimits(ok))).toEqual(ok);
    expect(toApiLimits(ok)).toEqual({ low_voltage: 200, high_voltage: 250, max_current: 5 });
  });
  it("faultReasons uses custom limits", () => {
    const r = faultReasons({ status: "FAULT", voltage: 230, current: 6 }, { lowV: 200, highV: 250, maxA: 5.5 });
    expect(r[0]).toMatch(/max 5.5/);
  });
});

describe("S45 money", () => {
  it("formats with currency", () => expect(formatMoney(1.234, "INR")).toBe("INR 1.23"));
});
