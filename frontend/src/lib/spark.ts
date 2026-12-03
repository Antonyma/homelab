import { clamp } from "./levels";

export type SparkPoint = { t: number; v: number | null };

const round = (value: number): number => Math.round(value * 10) / 10;

/**
 * Time-based sparkline path. The window's left edge maps to x=0 and `now` to
 * x=width, matching the old 2-minute chart. Null samples break the line
 * instead of interpolating across a gap.
 */
export function buildSparkPath(
  points: SparkPoint[],
  now: number,
  windowMs: number,
  width = 600,
  height = 100,
): string {
  if (!(windowMs > 0) || !Number.isFinite(now)) return "";

  const from = now - windowMs;
  const segments: string[] = [];
  let current: string[] = [];
  let finite = 0;

  const flush = () => {
    if (current.length) segments.push(current.join(" "));
    current = [];
  };

  for (const point of points) {
    if (!Number.isFinite(point.t) || point.t < from || point.t > now) continue;
    if (point.v == null || !Number.isFinite(point.v)) {
      flush();
      continue;
    }
    finite += 1;
    const x = round(Math.min(width, Math.max(0, width - ((now - point.t) / windowMs) * width)));
    const y = round(height - (clamp(point.v) / 100) * height);
    current.push(`${current.length ? "L" : "M"}${x},${y}`);
  }
  flush();

  return finite >= 2 ? segments.join(" ") : "";
}
