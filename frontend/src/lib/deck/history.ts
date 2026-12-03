import { HISTORY_MS } from "./config";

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

/** Valores finitos de una métrica, en orden, listos para el sparkline. */
export function seriesValues(series: HistorySample[], key: "cpu" | "ram"): number[] {
  const values: number[] = [];
  for (const sample of series) {
    const value = sample[key];
    if (value != null && Number.isFinite(value)) values.push(value);
  }
  return values;
}
