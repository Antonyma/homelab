import { describe, expect, it } from "vitest";
import {
  formatAgeHours,
  formatClock,
  formatNumber,
  formatPercent,
  formatRel,
  formatStamp,
  formatTemp,
  formatUptime,
} from "./format";

describe("format", () => {
  it("formats numbers with Spanish separators and hides missing data", () => {
    expect(formatNumber(12345.5, 1)).toBe("12.345,5");
    expect(formatNumber(0)).toBe("0");
    expect(formatNumber(null)).toBe("—");
    expect(formatNumber(undefined)).toBe("—");
    expect(formatNumber(Number.NaN)).toBe("—");
  });

  it("formats percentages and temperatures with units", () => {
    expect(formatPercent(48.2)).toBe("48 %");
    expect(formatPercent(null)).toBe("—");
    expect(formatTemp(48.24)).toBe("48,2 °C");
    expect(formatTemp(null)).toBe("—");
  });

  it("renders relative ages like the legacy panel", () => {
    expect(formatRel(-5000)).toBe("hace 0 s");
    expect(formatRel(0)).toBe("hace 0 s");
    expect(formatRel(54_000)).toBe("hace 54 s");
    expect(formatRel(90_000)).toBe("hace 2 min");
    expect(formatRel(3_600_000)).toBe("hace 1 h");
    expect(formatRel(90_000_000)).toBe("hace 1 d");
  });

  it("renders backup ages in minutes or hours", () => {
    expect(formatAgeHours(null)).toBe("—");
    expect(formatAgeHours(0.001)).toBe("1 min");
    expect(formatAgeHours(0.25)).toBe("15 min");
    expect(formatAgeHours(0.5)).toBe("30 min");
    expect(formatAgeHours(26)).toBe("26 h");
  });

  it("renders uptime as days/hours or hours/minutes", () => {
    expect(formatUptime(0)).toBe("0 h 0 min");
    expect(formatUptime(3600 + 60)).toBe("1 h 1 min");
    expect(formatUptime(90061)).toBe("1 d 1 h");
  });

  it("renders a 24-hour clock with and without seconds", () => {
    const date = new Date(2026, 0, 2, 9, 5, 7);
    expect(formatClock(date)).toBe("09:05");
    expect(formatStamp(date)).toBe("09:05:07");
  });
});
