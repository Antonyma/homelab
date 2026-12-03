import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContainerItem } from "@/lib/deck/types";
import type { FeedValue } from "@/state/feed";
import { feedValue } from "@/test/fixtures";
import { DockerTab } from "./docker-tab";

const { feedRef, api, log, refreshFast } = vi.hoisted(() => ({
  feedRef: { current: null as FeedValue | null },
  api: vi.fn(async () => ({ ok: true })),
  log: vi.fn(),
  refreshFast: vi.fn(),
}));

vi.mock("@/state", () => ({
  useFeed: () => feedRef.current,
  useAuth: () => ({ api }),
  useEventLog: () => ({ log, events: [], clearLog: () => {} }),
}));

const item = (name: string, running: boolean, cpu: number | null = 5): ContainerItem => ({
  name,
  short_id: name.slice(0, 3),
  image: `${name}:latest`,
  state: running ? "Up 3 hours" : "Exited (0) 2 hours ago",
  running,
  cpu_percent: running ? cpu : null,
  mem_percent: running ? 10 : null,
});

beforeEach(() => {
  localStorage.clear();
  api.mockClear();
  log.mockClear();
  refreshFast.mockClear();
  feedRef.current = feedValue({
    refreshFast,
    containers: {
      available: true,
      stats_available: true,
      items: [item("facturacion_app_v2", true, 24), item("psclient", true), item("watchtower", false)],
    },
  });
});

describe("DockerTab", () => {
  it("oculta por defecto los contenedores marcados en el catálogo y usa sus etiquetas", () => {
    render(<DockerTab />);
    const list = screen.getByRole("list", { name: "Contenedores" });
    expect(within(list).getByText("Facturación")).toBeInTheDocument();
    expect(within(list).queryByText("PSClient")).toBeNull();
    expect(screen.getByRole("button", { name: /Ocultos/ })).toHaveTextContent("1");

    fireEvent.click(screen.getByRole("button", { name: /Todos/ }));
    expect(within(list).getByText("PSClient")).toBeInTheDocument();
  });

  it("persiste la preferencia de ocultar un contenedor", () => {
    render(<DockerTab />);
    fireEvent.click(screen.getByRole("button", { name: "Ocultar Facturación de Visibles" }));
    expect(screen.queryByText("Facturación")).toBeNull();
    expect(JSON.parse(localStorage.getItem("homelabdeck_hidden") ?? "[]")).toEqual(["facturacion_app_v2", "psclient"]);
  });

  it("pide confirmación antes de detener y luego llama a la API", async () => {
    render(<DockerTab />);
    const stop = screen.getByRole("button", { name: "Detener Facturación" });
    fireEvent.click(stop);
    expect(api).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Confirmar: Detener Facturación" }));
    });
    expect(api).toHaveBeenCalledWith(
      "/api/containers/facturacion_app_v2/stop",
      expect.objectContaining({ method: "POST" }),
    );
    expect(refreshFast).toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("Facturación detenido.", "ok");
  });

  it("arranca un contenedor detenido sin confirmación", async () => {
    render(<DockerTab />);
    fireEvent.click(screen.getByRole("button", { name: /Detenidos/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Arrancar watchtower" }));
    });
    expect(api).toHaveBeenCalledWith("/api/containers/watchtower/start", expect.anything());
  });

  it("explica el error cuando Docker no responde", () => {
    feedRef.current = feedValue({ containers: { available: false, error: "docker no está disponible", items: [] } });
    render(<DockerTab />);
    expect(screen.getByRole("alert")).toHaveTextContent("docker no está disponible");
  });

  it("ofrece volver a mostrar todo cuando la búsqueda no encuentra nada", () => {
    render(<DockerTab />);
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: "zzz" } });
    expect(screen.getByText("Ningún contenedor coincide")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "muestra todos" }));
    expect(screen.getByText("Facturación")).toBeInTheDocument();
  });
});
