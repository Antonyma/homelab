import { describe, expect, it } from "vitest";
import {
  backupAgeLevel,
  buildDeckSummary,
  isStale,
  linkLevel,
  linkStatus,
  smartLevel,
  type DeckStatusInput,
} from "./status";
import type {
  AgentSnapshot,
  ContainersSnapshot,
  HostSnapshot,
  LinksSnapshot,
  StorageSnapshot,
} from "./types";

const NOW = 10_000_000;

function feed(overrides: Partial<DeckStatusInput> = {}): DeckStatusInput {
  return {
    host: null,
    containers: null,
    agent: null,
    links: null,
    storage: null,
    fresh: { host: 0, containers: 0, agent: 0, links: 0, tail: 0, storage: 0, alerts: 0 },
    failed: {
      host: false,
      containers: false,
      agent: false,
      links: false,
      tail: false,
      storage: false,
      alerts: false,
    },
    ...overrides,
  };
}

const host = (overrides: Partial<HostSnapshot> = {}): HostSnapshot => ({
  hostname: "pi",
  os: "Linux",
  arch: "aarch64",
  cpu_percent: 20,
  cpu_cores: [20, 20, 20, 20],
  ram_percent: 30,
  ram_used_gb: 1,
  ram_total_gb: 4,
  disk_percent: 50,
  disk_used_gb: 10,
  disk_total_gb: 20,
  temp_c: 45,
  uptime_seconds: 1000,
  net_sent_mb: 1,
  net_recv_mb: 2,
  net_sent_mbps: 0.1,
  net_recv_mbps: 0.2,
  timestamp: "2026-12-02T10:00:00Z",
  ...overrides,
});

const containers = (overrides: Partial<ContainersSnapshot> = {}): ContainersSnapshot => ({
  available: true,
  items: [
    {
      name: "a",
      short_id: "",
      image: "img-a",
      state: "Up",
      running: true,
      cpu_percent: 1,
      mem_percent: 2,
    },
    {
      name: "b",
      short_id: "",
      image: "img-b",
      state: "Up",
      running: true,
      cpu_percent: 3,
      mem_percent: 4,
    },
  ],
  ...overrides,
});

const links = (down = 0): LinksSnapshot => ({
  down,
  items: [
    { key: "a", label: "A", icon: "◈", url: "https://a", ok: down < 1, status: 200, latency_ms: 4 },
    { key: "b", label: "B", icon: "◈", url: "https://b", ok: down < 2, status: 200, latency_ms: 5 },
    { key: "c", label: "C", icon: "◈", url: "https://c", ok: down < 3, status: 200, latency_ms: 6 },
  ],
});

const storage = (ageHours: number | null, available = true): StorageSnapshot => ({
  filesystems: [],
  backups: {
    available,
    count: 1,
    latest: ageHours == null ? null : { name: "backup", age_hours: ageHours, size_mb: 10 },
    size_mb: 10240,
    destination: "HDD USB",
  },
  hdd: { mounted: true, mount: "/media/hdd" },
  smart_available: true,
  smart: null,
  updated: "2026-12-02T10:00:00Z",
});

const agent = (online = true, ageSeconds = 1): AgentSnapshot => ({
  online,
  age_seconds: ageSeconds,
  last: {
    hostname: "torre",
    cpu_percent: 10,
    gpu_percent: 20,
    cpu_temp_c: 40,
    gpu_temp_c: 45,
    ram_percent: 30,
    ram_used_gb: 4,
    ram_total_gb: 16,
    disk_percent: 40,
    net_sent_mb: 1,
    net_recv_mb: 2,
    net_sent_mbps: 0.1,
    net_recv_mbps: 0.2,
    timestamp: "2026-12-02T10:00:00Z",
  },
});

describe("isStale", () => {
  it("only marks data stale once it has a timestamp outside the window", () => {
    expect(isStale(0, NOW, 7000)).toBe(false);
    expect(isStale(NOW - 7000, NOW, 7000)).toBe(false);
    expect(isStale(NOW - 7001, NOW, 7000)).toBe(true);
    expect(isStale(NOW - 1, NOW, 7000, true)).toBe(true);
  });
});

describe("linkStatus", () => {
  it("follows the legacy connection pill", () => {
    expect(linkStatus({ lastFast: 0, lastFastOk: null })).toEqual({
      level: "idle",
      label: "Conectando",
    });
    expect(linkStatus({ lastFast: NOW, lastFastOk: true })).toEqual({
      level: "ok",
      label: "Enlace activo",
    });
    expect(linkStatus({ lastFast: NOW, lastFastOk: false })).toEqual({
      level: "crit",
      label: "Sin enlace",
    });
  });
});

describe("buildDeckSummary", () => {
  it("returns idle entries before the first reading", () => {
    const summary = buildDeckSummary(feed(), NOW);
    expect(summary.overall).toBe("idle");
    for (const entry of [summary.host, summary.docker, summary.services, summary.backups, summary.tower]) {
      expect(entry.level).toBe("idle");
      expect(entry.value).toBe("—");
      expect(entry.meta).toBe("sin datos");
    }
  });

  it("summarises a healthy deck", () => {
    const summary = buildDeckSummary(
      feed({
        host: host(),
        containers: containers(),
        links: links(),
        storage: storage(2),
        agent: agent(),
        fresh: {
          host: NOW,
          containers: NOW,
          agent: NOW,
          links: NOW,
          tail: NOW,
          storage: NOW,
          alerts: NOW,
        },
      }),
      NOW,
    );

    expect(summary.host).toEqual({ level: "ok", value: "45 °C", meta: "CPU 20 % · RAM 30 %" });
    expect(summary.docker).toEqual({ level: "ok", value: "2/2", meta: "todos en marcha" });
    expect(summary.services).toEqual({ level: "ok", value: "3/3", meta: "todos responden" });
    expect(summary.backups).toEqual({ level: "ok", value: "2 h", meta: "10,0 GB · HDD USB" });
    expect(summary.tower).toEqual({
      level: "ok",
      value: "10 %",
      meta: "RAM 30 % · disco 40 %",
    });
    expect(summary.overall).toBe("ok");
  });

  it("marks the host stale when its last reading is too old", () => {
    const summary = buildDeckSummary(
      feed({ host: host(), fresh: { ...feed().fresh, host: NOW - 8000 } }),
      NOW,
    );
    expect(summary.host.level).toBe("stale");
  });

  it("surfaces stopped containers and inaccessible Docker", () => {
    const stopped = containers({
      items: [
        { name: "a", short_id: "", image: "a", state: "Up", running: true, cpu_percent: 1, mem_percent: 2 },
        { name: "b", short_id: "", image: "b", state: "Exited", running: false, cpu_percent: null, mem_percent: null },
      ],
    });
    expect(buildDeckSummary(feed({ containers: stopped }), NOW).docker).toEqual({
      level: "warn",
      value: "1/2",
      meta: "1 detenido",
    });

    expect(
      buildDeckSummary(
        feed({ containers: { available: false, error: "boom", items: [] } }),
        NOW,
      ).docker,
    ).toEqual({ level: "crit", value: "sin datos", meta: "Docker no responde" });
  });

  it("escalates backup age and reports unavailable destinations", () => {
    expect(buildDeckSummary(feed({ storage: storage(30) }), NOW).backups.level).toBe("warn");
    expect(buildDeckSummary(feed({ storage: storage(50) }), NOW).backups.level).toBe("crit");
    expect(buildDeckSummary(feed({ storage: storage(null) }), NOW).backups.level).toBe("crit");
    expect(buildDeckSummary(feed({ storage: storage(2, false) }), NOW).backups).toEqual({
      level: "crit",
      value: "sin datos",
      meta: "no se puede leer el destino",
    });
  });

  it("warns when services do not answer", () => {
    expect(buildDeckSummary(feed({ links: links(1) }), NOW).services).toEqual({
      level: "warn",
      value: "2/3",
      meta: "1 sin respuesta",
    });
  });

  it("reports an offline tower with its last sample age", () => {
    expect(buildDeckSummary(feed({ agent: agent(false, 120) }), NOW).tower).toEqual({
      level: "warn",
      value: "sin datos",
      meta: "última muestra hace 2 min",
    });
  });

  it("takes the worst entry as the overall level", () => {
    const summary = buildDeckSummary(
      feed({
        host: host(),
        containers: { available: false, error: "boom", items: [] },
        links: links(1),
        storage: storage(2),
        agent: agent(),
      }),
      NOW,
    );
    expect(summary.overall).toBe("crit");
  });
});

describe("level helpers", () => {
  it("grades backup age", () => {
    expect(backupAgeLevel(2)).toBe("ok");
    expect(backupAgeLevel(30)).toBe("warn");
    expect(backupAgeLevel(49)).toBe("crit");
    expect(backupAgeLevel(null)).toBe("crit");
  });

  it("grades links by availability and latency", () => {
    expect(linkLevel({ ok: false, latency_ms: 10 })).toBe("crit");
    expect(linkLevel({ ok: true, latency_ms: 80 })).toBe("ok");
    expect(linkLevel({ ok: true, latency_ms: 600 })).toBe("warn");
    expect(linkLevel({ ok: true, latency_ms: 2000 })).toBe("crit");
    expect(linkLevel({ ok: true, latency_ms: null })).toBe("ok");
  });

  it("maps SMART states", () => {
    expect(smartLevel("PASSED")).toBe("ok");
    expect(smartLevel("UNSUPPORTED")).toBe("stale");
    expect(smartLevel("FAILED")).toBe("crit");
  });
});
