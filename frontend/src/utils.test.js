import { describe, expect, it } from "vitest";
import { faultReasons, formatUptime, toPoint } from "./utils.js";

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
