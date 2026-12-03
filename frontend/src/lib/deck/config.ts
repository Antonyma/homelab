export const REFRESH_MS = 2000;
export const SLOW_MS = 10000;
export const ALERTS_MS = 30000;
export const REQUEST_TIMEOUT_MS = 8000;
export const HISTORY_MS = 120000;
export const MAX_LOG_LINES = 60;

/**
 * Freshness windows mirror the legacy panel: data is stale after three missed
 * fast/slow ticks. Kept as a derived record so a poll-interval change cannot
 * leave the thresholds behind.
 */
export const STALE_MS = {
  fast: REFRESH_MS * 3 + 1000,
  slow: SLOW_MS * 3 + 2000,
  alerts: ALERTS_MS * 2 + 5000,
} as const;

export const TOKEN_STORAGE_KEYS = ["homelabdeck_token", "neondeck_token"] as const;
export const HIDDEN_STORAGE_KEYS = ["homelabdeck_hidden", "neondeck_hidden_containers"] as const;

export type ContainerMeta = {
  label: string;
  icon?: string;
  url?: string;
  defaultVisible?: boolean;
};

/** Labels and shortcuts mirrored from web/config.js. */
export const CONTAINER_META: Record<string, ContainerMeta> = {
  facturacion_app_v2: {
    label: "Facturación",
    icon: "€",
    url: "https://pi.tail8ce30a.ts.net:8443/",
    defaultVisible: true,
  },
  vaultwarden: { label: "Vaultwarden", icon: "◉", url: "/vault/", defaultVisible: true },
  portainer: {
    label: "Portainer",
    icon: "▣",
    url: "https://pi.tail8ce30a.ts.net:8444/",
    defaultVisible: true,
  },
  "uptime-kuma": {
    label: "Uptime Kuma",
    icon: "◉",
    url: "https://pi.tail8ce30a.ts.net:8445/",
    defaultVisible: true,
  },
  dozzle: {
    label: "Dozzle",
    icon: "≋",
    url: "https://pi.tail8ce30a.ts.net:8446/",
    defaultVisible: true,
  },
  adguardhome: {
    label: "AdGuard",
    icon: "◈",
    url: "https://pi.tail8ce30a.ts.net:8447/",
    defaultVisible: true,
  },
  nginx_proxy_manager: {
    label: "NPM Admin",
    icon: "▤",
    url: "https://pi.tail8ce30a.ts.net:8448/",
    defaultVisible: true,
  },
  homeassistant: {
    label: "Home Assistant",
    icon: "⌂",
    url: "https://pi.tail8ce30a.ts.net:8449/",
    defaultVisible: true,
  },
  "stremio-server": { label: "Stremio", icon: "▶", defaultVisible: true },
  watchtower: { label: "Watchtower", icon: "⟳", defaultVisible: true },
  psclient: { label: "PSClient", defaultVisible: false },
  repocket: { label: "Repocket", defaultVisible: false },
  honeygain: { label: "Honeygain", defaultVisible: false },
  pawnsapp: { label: "Pawnsapp", defaultVisible: false },
};

export type QrTarget = { key: string; label: string; url: string };

/** Keys must exist in backend/links.json or /api/qr/{key} returns 404. */
export const QR_TARGETS: readonly QrTarget[] = [
  { key: "facturacion", label: "Facturación", url: "https://pi.tail8ce30a.ts.net:8443/" },
  { key: "panel", label: "Panel", url: "https://pi.tail8ce30a.ts.net/" },
];
