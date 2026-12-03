export type Level = "ok" | "warn" | "crit" | "stale" | "idle";

export const clamp = (value: number | null | undefined): number =>
  Math.min(100, Math.max(0, Number(value) || 0));

/**
 * Ported from the legacy panel: per-metric thresholds are preserved so the
 * migration does not silently change when a value turns amber or red.
 */
export function levelPct(value: number | null | undefined, warn = 80, crit = 92): Level {
  if (value == null || Number.isNaN(Number(value))) return "stale";
  if (Number(value) >= crit) return "crit";
  if (Number(value) >= warn) return "warn";
  return "ok";
}

export function levelTemp(value: number | null | undefined): Level {
  if (value == null || Number.isNaN(Number(value))) return "stale";
  if (Number(value) >= 82) return "crit";
  if (Number(value) >= 72) return "warn";
  return "ok";
}

export const isCritical = (level: Level): boolean => level === "crit";

export const LEVEL_LABEL: Record<Level, string> = {
  ok: "OK",
  warn: "AVISO",
  crit: "CRÍTICO",
  stale: "SIN DATOS",
  idle: "INACTIVO",
};
