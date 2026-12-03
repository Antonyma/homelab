const DASH = "—";

const asFinite = (value: number | null | undefined): number | null => {
  if (value == null) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

export function formatNumber(value: number | null | undefined, digits = 0): string {
  const numeric = asFinite(value);
  if (numeric == null) return DASH;
  return numeric.toLocaleString("es-ES", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatPercent(value: number | null | undefined): string {
  return value == null ? DASH : `${formatNumber(value)} %`;
}

export function formatTemp(value: number | null | undefined, digits = 1): string {
  return value == null ? DASH : `${formatNumber(value, digits)} °C`;
}

export function formatRel(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `hace ${seconds} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.round(hours / 24)} d`;
}

export function formatAgeHours(hours: number | null | undefined): string {
  if (hours == null || !Number.isFinite(hours)) return DASH;
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  return `${formatNumber(hours)} h`;
}

export function formatUptime(seconds: number | null | undefined): string {
  const total = Math.max(0, Number(seconds) || 0);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return days ? `${days} d ${hours} h` : `${hours} h ${minutes} min`;
}

export function formatClock(value: Date | string | number = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

export function formatStamp(value: Date = new Date()): string {
  return value.toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
}
