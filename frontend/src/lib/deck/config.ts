export const REFRESH_MS = 2000;
export const SLOW_MS = 10000;
export const ALERTS_MS = 15000;
export const LOGS_MS = 5000;
export const REQUEST_TIMEOUT_MS = 8000;
export const ACTION_TIMEOUT_MS = 35000;
export const HISTORY_MS = 120000;
export const MAX_LOG_LINES = 60;
/** Cadencia con la que se reevalúa la frescura de los datos (no el reloj visible). */
export const STALE_TICK_MS = 5000;

/**
 * Data is stale after three missed fast/slow ticks. Derived from the poll
 * intervals so a change there cannot leave the thresholds behind.
 */
export const STALE_MS = {
  fast: REFRESH_MS * 3 + 1000,
  slow: SLOW_MS * 3 + 2000,
  alerts: ALERTS_MS * 2 + 5000,
} as const;

export const TOKEN_STORAGE_KEYS = ["homelabdeck_token", "neondeck_token"] as const;
export const HIDDEN_STORAGE_KEYS = ["homelabdeck_hidden", "neondeck_hidden_containers"] as const;

/** Latencia HTTP de un acceso: por encima de estos ms se marca aviso / crítico. */
export const LATENCY_MS = { warn: 400, crit: 1500 } as const;
