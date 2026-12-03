import { initialFeed } from "@/lib/deck/feed";
import type { AgentSample, Catalog, DeckSlice, HostSnapshot, StorageSnapshot } from "@/lib/deck/types";
import type { FeedValue } from "@/state/feed";

export const host: HostSnapshot = {
  hostname: "pi",
  os: "Linux 6.12.0-v8+",
  arch: "aarch64",
  cpu_percent: 12.5,
  cpu_cores: [12, 13, 12, 13],
  ram_percent: 34.2,
  ram_used_gb: 2.1,
  ram_total_gb: 8,
  disk_percent: 41.8,
  disk_used_gb: 33,
  disk_total_gb: 64,
  temp_c: 48.2,
  uptime_seconds: 90061,
  net_sent_mb: 1200,
  net_recv_mb: 3400,
  net_sent_mbps: 0.12,
  net_recv_mbps: 0.43,
  timestamp: "2026-12-03T10:00:00Z",
};

export const agentSample: AgentSample = {
  hostname: "torre",
  cpu_percent: 24.4,
  gpu_percent: null,
  gpu_temp_c: null,
  cpu_temp_c: 55,
  ram_percent: 48.6,
  ram_used_gb: 7.8,
  ram_total_gb: 16,
  disk_percent: 62.3,
  net_sent_mb: 500,
  net_recv_mb: 900,
  net_sent_mbps: 0.1,
  net_recv_mbps: 0.4,
  timestamp: "2026-12-03T10:00:00Z",
};

export const storage: StorageSnapshot = {
  filesystems: [
    { mount: "/", fstype: "ext4", percent: 41.8, total_gb: 64, used_gb: 27, free_gb: 37 },
    { mount: "/media/antonyma/HDD", fstype: "ntfs3", percent: 71, total_gb: 1000, used_gb: 710, free_gb: 290 },
  ],
  backups: {
    available: true,
    count: 2,
    latest: { name: "docker_opt_20261203_030000.tar.gz", created: null, age_hours: 5, size_mb: 900 },
    items: [],
    size_mb: 2048,
    dir: "/media/antonyma/HDD/backups",
    destination: "HDD USB",
    using_fallback: false,
    roots: ["/media/antonyma/HDD/backups"],
  },
  hdd: { mounted: true, mount: "/media/antonyma/HDD" },
  smart_available: false,
  smart: null,
};

export const catalog: Catalog = {
  containers: {
    facturacion_app_v2: { label: "Facturación", icon: "€", url: "https://example.test/", hidden: false },
    psclient: { label: "PSClient", icon: null, url: null, hidden: true },
  },
  qr: [{ key: "panel", label: "Panel", url: "https://example.test/" }],
};

const allSlices = <T,>(value: T): Record<DeckSlice, T> => ({
  host: value,
  containers: value,
  agent: value,
  links: value,
  tail: value,
  storage: value,
  alerts: value,
});

export function feedValue(overrides: Partial<FeedValue> = {}): FeedValue {
  return {
    ...initialFeed(),
    host,
    storage,
    containers: { available: true, stats_available: true, items: [] },
    fresh: allSlices(Date.now()),
    failed: allSlices(false),
    lastFast: Date.now(),
    lastFastOk: true,
    history: {
      host: [
        { t: 1000, cpu: 10, ram: 20 },
        { t: 3000, cpu: 30, ram: 40 },
      ],
      tower: [],
    },
    catalog,
    refreshFast: () => {},
    ...overrides,
  };
}
