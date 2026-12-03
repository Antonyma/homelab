import { describe, expect, it } from "vitest";
import { clamp, levelPct, levelTemp } from "./levels";

describe("clamp", () => {
  it("keeps values inside 0..100 and neutralises NaN", () => {
    expect(clamp(-5)).toBe(0);
    expect(clamp(150)).toBe(100);
    expect(clamp(42.6)).toBe(42.6);
    expect(clamp(Number.NaN)).toBe(0);
    expect(clamp(null)).toBe(0);
  });
});

describe("levelPct", () => {
  it("maps percentages to the four HUD levels at the given thresholds", () => {
    expect(levelPct(null)).toBe("stale");
    expect(levelPct(0)).toBe("ok");
    expect(levelPct(79.9)).toBe("ok");
    expect(levelPct(80)).toBe("warn");
    expect(levelPct(91.9)).toBe("warn");
    expect(levelPct(92)).toBe("crit");
  });

  it("honours per-metric thresholds", () => {
    expect(levelPct(74, 75, 90)).toBe("ok");
    expect(levelPct(75, 75, 90)).toBe("warn");
    expect(levelPct(90, 75, 90)).toBe("crit");
  });
});

describe("levelTemp", () => {
  it("uses the 72/82 °C thresholds from the current panel", () => {
    expect(levelTemp(null)).toBe("stale");
    expect(levelTemp(71.9)).toBe("ok");
    expect(levelTemp(72)).toBe("warn");
    expect(levelTemp(81.9)).toBe("warn");
    expect(levelTemp(82)).toBe("crit");
  });
});
