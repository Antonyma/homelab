// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DeckContextValue } from "./deck-provider";
import type {
  AgentSample,
  AgentSnapshot,
  DeckSlice,
  HostSnapshot,
  StorageSnapshot,
} from "@/lib/deck/types";
import { SummaryTab } from "./summary-tab";

const { deckRef } = vi.hoisted(() => ({
  deckRef: { current: null as DeckContextValue | null },
}));

vi.mock("./deck-provider", () => ({ useDeck: () => deckRef.current }));

const host: HostSnapshot = {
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
  temp_c: null,
  uptime_seconds: 90061,
  net_sent_mb: 1200,
  net_recv_mb: 3400,
  net_sent_mbps: 0.12,
  net_recv_mbps: 0.43,
  timestamp: "2026-12-03T10:00:00Z",
};

const sample: AgentSample = {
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

const storage: StorageSnapshot = {
  filesystems: [
    { mount: "/", fstype: "ext4", percent: 41.8, total_gb: 64, free_gb: 37 },
    { mount: "/media/antonyma/HDD", fstype: "ntfs3", percent: 71, total_gb: 1000, free_gb: 290 },
  ],
  backups: {
    available: true,
    count: 2,
    latest: null,
    items: [],
    size_mb: 2048,
    dir: "/media/antonyma/HDD/backups",
    destination: "HDD USB · NTFS",
    using_fallback: false,
    roots: ["/media/antonyma/HDD/backups"],
  },
  hdd: { mounted: true, mount: "/media/antonyma/HDD" },
  smart_available: false,
  smart: null,
};

const freshLevel: Record<DeckSlice, number> = {
  host: 1,
  containers: 1,
  agent: 1,
  links: 1,
  tail: 1,
  storage: 1,
  alerts: 1,
};
const failedLevel: Record<DeckSlice, boolean> = {
  host: false,
  containers: false,
  agent: false,
  links: false,
  tail: false,
  storage: false,
  alerts: false,
};

function deck(overrides: Partial<DeckContextValue> = {}): DeckContextValue {
  return {
    status: "ready",
    saving: false,
    gateError: "",
    submitToken: async () => {},
    host,
    containers: { available: true, items: [] },
    agent: null,
    links: null,
    tail: null,
    storage,
    alerts: [],
    fresh: freshLevel,
    failed: failedLevel,
    lastFast: 1,
    lastFastOk: true,
    lastSlow: 1,
    history: {
      host: [
        { t: 1000, cpu: 10, ram: 20 },
        { t: 3000, cpu: 30, ram: 40 },
      ],
      tower: [],
    },
    events: [],
    log: () => {},
    clearLog: () => {},
    dockerLines: [],
    logTarget: "",
    setLogTarget: () => {},
    ...overrides,
  };
}

describe("SummaryTab", () => {
  beforeEach(() => {
    deckRef.current = deck();
  });

  it("muestra el núcleo con guiones cuando no hay sensor o HDD montado", () => {
    deckRef.current = deck({
      host: { ...host, temp_c: null },
      storage: { ...storage, hdd: { mounted: false, mount: null } },
      history: { host: [], tower: [] },
    });

    const { container } = render(<SummaryTab />);

    expect(screen.getByRole("heading", { name: "NÚCLEO · RASPBERRY PI" })).toBeInTheDocument();
    expect(screen.getByText("Linux 6.12.0-v8+")).toBeInTheDocument();
    expect(screen.getByText("SIN CONEXIÓN")).toBeInTheDocument();

    const coreTemp = screen.getAllByRole("progressbar", { name: "TEMP CPU" })[0];
    expect(coreTemp).toHaveAttribute("data-level", "stale");
    expect(coreTemp).toHaveAttribute("aria-valuetext", "—");
    expect(screen.getByText("HDD USB").parentElement).toHaveTextContent("—");
    expect(container.querySelector(".sparkline__legend")).toBeNull();
  });

  it("muestra la telemetría de la torre y marca los sensores Windows ausentes", () => {
    const online: AgentSnapshot = { online: true, age_seconds: 0.2, last: sample };
    deckRef.current = deck({ agent: online });

    render(<SummaryTab />);

    expect(screen.getByRole("heading", { name: "TORRE ANTONIO" })).toBeInTheDocument();
    expect(screen.getByText("EN LÍNEA · 0.2s")).toBeInTheDocument();

    const gpu = screen.getByRole("progressbar", { name: "GPU" });
    expect(gpu).toHaveAttribute("data-level", "stale");
    expect(gpu).toHaveAttribute("aria-valuetext", "—");

    const towerTemp = screen.getAllByRole("progressbar", { name: "TEMP CPU" })[1];
    expect(towerTemp).toHaveAttribute("aria-valuetext", "55,0 °C");
    expect(screen.getByRole("progressbar", { name: "TEMP GPU" })).toHaveAttribute(
      "aria-valuetext",
      "—",
    );
    expect(screen.getAllByText("RAM USADA")[1].parentElement).toHaveTextContent("7,8 / 16,0 GB");
  });

  it("dibuja el historial compartido de CPU y RAM del núcleo con su leyenda", () => {
    const { container } = render(<SummaryTab />);

    const chart = container.querySelector(".sparkline");
    expect(chart?.querySelectorAll("polyline")).toHaveLength(2);
    expect(chart?.querySelector(".sparkline__legend")).toHaveTextContent("CPU");
    expect(chart?.querySelector(".sparkline__legend")).toHaveTextContent("RAM");
    expect(screen.getByText("HDD USB").parentElement).toHaveTextContent("290 GB libres");
    expect(screen.getByText("UPTIME").parentElement).toHaveTextContent("1 d 1 h");
  });
});
