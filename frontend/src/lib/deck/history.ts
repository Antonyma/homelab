import { HISTORY_MS } from "./config";
import type { SparkPoint } from "@/lib/spark";

export type HistorySample = { t: number; cpu: number | null; ram: number | null };

export type DeckHistory = { host: HistorySample[]; tower: HistorySample[] };

export function emptyHistory(): DeckHistory {
  return { host: [], tower: [] };
}

export function appendHistorySample(
  series: HistorySample[],
  sample: HistorySample,
  now: number,
  windowMs = HISTORY_MS,
): HistorySample[] {
  return [...series.filter((entry) => entry.t >= now - windowMs), sample];
}

export function toSparkPoints(series: HistorySample[], key: "cpu" | "ram"): SparkPoint[] {
  return series.map((sample) => ({ t: sample.t, v: sample[key] }));
}
