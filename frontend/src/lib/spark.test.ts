import { describe, expect, it } from "vitest";
import { buildSparkPath } from "./spark";

describe("buildSparkPath", () => {
  it("returns an empty path when there are fewer than two samples", () => {
    expect(buildSparkPath([], 1000, 1000)).toBe("");
    expect(buildSparkPath([{ t: 1000, v: 50 }], 1000, 1000)).toBe("");
  });

  it("maps the window to x and 0..100 to an inverted y", () => {
    const path = buildSparkPath(
      [
        { t: 0, v: 0 },
        { t: 1000, v: 100 },
      ],
      1000,
      1000,
    );
    expect(path).toBe("M0,100 L600,0");
  });

  it("breaks the line at null samples instead of interpolating", () => {
    const path = buildSparkPath(
      [
        { t: 0, v: 50 },
        { t: 500, v: null },
        { t: 1000, v: 50 },
      ],
      1000,
      1000,
    );
    expect(path).toBe("M0,50 M600,50");
  });

  it("clips samples outside the window and clamps the value range", () => {
    const path = buildSparkPath(
      [
        { t: -500, v: 20 },
        { t: 0, v: -10 },
        { t: 1000, v: 180 },
        { t: 2000, v: 40 },
      ],
      1000,
      1000,
    );
    expect(path).toBe("M0,100 L600,0");
  });
});
