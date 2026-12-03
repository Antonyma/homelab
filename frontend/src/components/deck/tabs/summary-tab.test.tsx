import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildDeckSummary } from "@/lib/deck/status";
import type { AgentSnapshot } from "@/lib/deck/types";
import type { FeedValue } from "@/state/feed";
import { agentSample, feedValue, host, storage } from "@/test/fixtures";
import { SummaryTab } from "./summary-tab";

const { feedRef } = vi.hoisted(() => ({ feedRef: { current: null as FeedValue | null } }));
vi.mock("@/state", () => ({ useFeed: () => feedRef.current }));

function renderTab(overrides: Partial<FeedValue> = {}) {
  feedRef.current = feedValue(overrides);
  const summary = buildDeckSummary(feedRef.current, Date.now());
  return render(<SummaryTab summary={summary} />);
}

describe("SummaryTab", () => {
  beforeEach(() => {
    feedRef.current = null;
  });

  it("muestra guiones y estado sin datos cuando falta un sensor, nunca un 0 inventado", () => {
    const { container } = renderTab({
      host: { ...host, temp_c: null },
      storage: { ...storage, hdd: { mounted: false, mount: null } },
      history: { host: [], tower: [] },
    });

    expect(screen.getByRole("heading", { name: "NÚCLEO · RASPBERRY PI" })).toBeInTheDocument();
    expect(screen.getByText("Linux 6.12.0-v8+")).toBeInTheDocument();
    expect(screen.getByText("Sin conexión")).toBeInTheDocument();

    const coreTemp = screen.getAllByRole("progressbar", { name: "TEMP CPU" })[0];
    expect(coreTemp).toHaveAttribute("data-level", "stale");
    expect(coreTemp).toHaveAttribute("aria-valuetext", "—");
    expect(screen.getByText("HDD USB").parentElement).toHaveTextContent("—");
    expect(container.querySelector(".sparkline")).toBeNull();
    expect(screen.getByText("Recopilando historial…")).toBeInTheDocument();
  });

  it("muestra la telemetría de la torre y marca los sensores Windows ausentes", () => {
    const online: AgentSnapshot = { online: true, age_seconds: 0.2, last: agentSample };
    renderTab({ agent: online });

    expect(screen.getByRole("heading", { name: "TORRE ANTONIO" })).toBeInTheDocument();
    expect(screen.getByText("En línea · 0,2 s")).toBeInTheDocument();

    const gpu = screen.getByRole("progressbar", { name: "GPU" });
    expect(gpu).toHaveAttribute("data-level", "stale");
    expect(gpu).toHaveAttribute("aria-valuetext", "—");

    const towerTemp = screen.getAllByRole("progressbar", { name: "TEMP CPU" })[1];
    expect(towerTemp).toHaveAttribute("aria-valuetext", "55,0 °C");
    expect(towerTemp).toHaveAttribute("data-level", "ok");
    expect(screen.getByRole("progressbar", { name: "TEMP GPU" })).toHaveAttribute("aria-valuetext", "—");
    expect(screen.getAllByText("RAM USADA")[1].parentElement).toHaveTextContent("7,8 / 16,0 GB");
  });

  it("conserva las últimas cifras de la torre en gris cuando se desconecta", () => {
    renderTab({ agent: { online: false, age_seconds: 120, last: agentSample } });
    const cpu = screen.getAllByRole("progressbar", { name: "CPU" })[1];
    expect(cpu).toHaveAttribute("data-level", "stale");
    expect(cpu).toHaveAttribute("aria-valuetext", "24 %");
  });

  it("dibuja el historial de CPU y RAM con escala fija y su leyenda", () => {
    const { container } = renderTab();
    const chart = container.querySelector(".sparkline");
    expect(chart?.querySelectorAll("polyline")).toHaveLength(2);
    expect(chart?.querySelector(".sparkline__legend")).toHaveTextContent("CPU");
    expect(chart?.querySelector(".sparkline__legend")).toHaveTextContent("RAM");
    expect(screen.getByText("HDD USB").parentElement).toHaveTextContent("290 GB libres");
    expect(screen.getByText("UPTIME").parentElement).toHaveTextContent("1 d 1 h");
  });

  it("resume el estado general en tarjetas", () => {
    renderTab();
    expect(screen.getByText("Contenedores")).toBeInTheDocument();
    expect(screen.getByText("Última copia").parentElement?.parentElement).toHaveTextContent("5 h");
  });
});
