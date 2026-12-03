export type DeckSlice =
  | "host"
  | "containers"
  | "agent"
  | "links"
  | "tail"
  | "storage"
  | "alerts";

export type HostSnapshot = {
  hostname: string;
  os: string;
  arch: string;
  cpu_percent: number;
  cpu_cores: number[];
  ram_percent: number;
  ram_used_gb: number;
  ram_total_gb: number;
  disk_percent: number;
  disk_used_gb: number;
  disk_total_gb: number;
  temp_c: number | null;
  uptime_seconds: number;
  net_sent_mb: number;
  net_recv_mb: number;
  net_sent_mbps: number;
  net_recv_mbps: number;
  timestamp: string;
};

export type ContainerItem = {
  name: string;
  short_id: string;
  image: string;
  state: string;
  running: boolean;
  cpu_percent: number | null;
  mem_percent: number | null;
};

export type ContainersSnapshot = {
  available: boolean;
  stats_available?: boolean;
  error?: string;
  items: ContainerItem[];
};

export type AgentSample = {
  hostname: string;
  cpu_percent: number;
  gpu_percent: number | null;
  gpu_temp_c: number | null;
  cpu_temp_c: number | null;
  ram_percent: number;
  ram_used_gb: number;
  ram_total_gb: number;
  disk_percent: number;
  net_sent_mb: number;
  net_recv_mb: number;
  net_sent_mbps: number;
  net_recv_mbps: number;
  timestamp: string;
};

export type AgentSnapshot = {
  online: boolean;
  age_seconds: number | null;
  last: AgentSample | null;
};

export type LinkItem = {
  key: string;
  label: string;
  icon: string;
  url: string;
  ok: boolean;
  status: number | string;
  latency_ms: number | null;
};

export type LinksSnapshot = {
  items: LinkItem[];
  down: number;
};

export type TailHandler = { path: string; target: string };

export type TailHost = {
  key: string;
  host: string;
  port: string;
  funnel: boolean;
  handlers: TailHandler[];
};

export type TailPeer = { name: string; online: boolean; os: string };

export type TailscaleSnapshot = {
  available: boolean;
  error?: string;
  hostname?: string;
  hosts: TailHost[];
  peers: TailPeer[];
  funnel_hosts: string[];
  updated?: string;
};

export type Filesystem = {
  mount: string;
  fstype: string;
  percent: number;
  total_gb: number;
  used_gb?: number;
  free_gb: number;
};

export type BackupItem = {
  name: string;
  created?: string | null;
  age_hours: number;
  size_mb: number | null;
  dir?: string;
  destination?: string;
};

export type BackupsSnapshot = {
  available: boolean;
  error?: string;
  count: number;
  latest: BackupItem | null;
  items?: BackupItem[];
  size_mb?: number | null;
  dir?: string | null;
  destination?: string | null;
  using_fallback?: boolean;
  roots?: string[];
};

export type SmartDevice = { device: string; status: string; detail?: string };

export type StorageSnapshot = {
  filesystems: Filesystem[];
  backups: BackupsSnapshot;
  hdd: { mounted: boolean; mount: string | null };
  smart_available?: boolean;
  smart: { updated?: string; devices?: SmartDevice[] } | null;
  updated?: string;
};

export type AlertLevel = "critical" | "warning" | "info";

export type AlertItem = {
  id: string;
  level: AlertLevel;
  title: string;
  detail: string;
  since: string;
};

export type AlertsSnapshot = {
  items: AlertItem[];
  count: number;
  updated?: string;
};

export type ContainerLogs = {
  name: string;
  lines: number;
  text: string;
};

export type ContainerAction = "start" | "stop" | "restart";

export type ContainerDetail = {
  name: string;
  id: string;
  image: string;
  created: string;
  started_at: string;
  status: string;
  running: boolean;
  health: string | null;
  restart_count: number;
  restart_policy: string | null;
  networks: string[];
  ports: string[];
  mounts: number;
  compose: string | null;
};

export type CatalogContainer = {
  label: string;
  icon: string | null;
  url: string | null;
  hidden: boolean;
};

export type QrTarget = { key: string; label: string; url: string };

/** Fuente única servida por GET /api/catalog (backend/data/catalog.json). */
export type Catalog = {
  containers: Record<string, CatalogContainer>;
  qr: QrTarget[];
};
