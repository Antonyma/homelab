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

/** Capacidad expresada en GB; pasa a TB a partir de 1000 GB. */
export function formatGb(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(Number(value))) return DASH;
  const gb = Number(value);
  if (gb >= 1000) return `${formatNumber(gb / 1024, 1)} TB`;
  return `${formatNumber(gb, gb < 10 ? 1 : 0)} GB`;
}

/** Tamaño expresado en MB; pasa a GB a partir de 1024 MB. */
export function formatMb(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(Number(value))) return DASH;
  const mb = Number(value);
  if (mb >= 1024) return `${formatNumber(mb / 1024, 1)} GB`;
  return `${formatNumber(mb, mb < 10 ? 1 : 0)} MB`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return DASH;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return DASH;
  return date.toLocaleString("es-ES", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

export function formatMbps(received: number | null | undefined, sent: number | null | undefined): string {
  if (received == null || sent == null) return DASH;
  return `↓ ${formatNumber(received, 2)} · ↑ ${formatNumber(sent, 2)} Mbps`;
}

export function formatMemory(used: number | null | undefined, total: number | null | undefined): string {
  if (used == null || total == null || !total) return DASH;
  return `${formatNumber(used, 1)} / ${formatNumber(total, 1)} GB`;
}
