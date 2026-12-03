import { describe, expect, it } from "vitest";
import { appendHistorySample, emptyHistory, toSparkPoints } from "./history";

describe("deck history", () => {
  it("keeps the first sample", () => {
    expect(appendHistorySample([], { t: 1, cpu: 20, ram: 40 }, 1_000)).toEqual([
      { t: 1, cpu: 20, ram: 40 },
    ]);
  });

  it("drops samples older than the rolling window", () => {
    expect(
      appendHistorySample(
        [{ t: 1, cpu: 20, ram: 40 }],
        { t: 130_001, cpu: 30, ram: null },
        130_001,
      ),
    ).toEqual([{ t: 130_001, cpu: 30, ram: null }]);
  });

  it("maps a history key to spark points without interpolating nulls", () => {
    expect(toSparkPoints([{ t: 5, cpu: 10, ram: null }], "ram")).toEqual([{ t: 5, v: null }]);
  });

  it("returns independent empty series", () => {
    const first = emptyHistory();
    first.host.push({ t: 1, cpu: 1, ram: 1 });
    expect(emptyHistory()).toEqual({ host: [], tower: [] });
  });
});
