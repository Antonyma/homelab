import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HostSnapshot } from "@/lib/deck/types";
import { DeckProvider, useDeck } from "./deck-provider";

const host: HostSnapshot = {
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
};

function json(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    statusText: "OK",
    json: async () => body,
  } as Response;
}

function mockFetch() {
  return vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes("/api/host")) return json(host);
    if (url.includes("/api/containers")) return json({ available: true, items: [] });
    if (url.includes("/api/agent")) return json({ online: false, age_seconds: null, last: null });
    if (url.includes("/api/links")) return json({ items: [], down: 0 });
    if (url.includes("/api/tailscale")) {
      return json({ available: true, hosts: [], peers: [], funnel_hosts: [] });
    }
    if (url.includes("/api/storage")) {
      return json({
        filesystems: [],
        backups: { available: true, count: 0, latest: null, size_mb: 0, destination: "HDD" },
        hdd: { mounted: true, mount: null },
        smart: null,
      });
    }
    if (url.includes("/api/alerts")) return json({ items: [], count: 0 });
    return json({});
  });
}

function Probe() {
  const { status, host, submitToken, gateError, history } = useDeck();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="host">{host?.hostname ?? "-"}</span>
      <span data-testid="history">{history.host.length}</span>
      <span data-testid="error">{gateError}</span>
      <button type="button" onClick={() => void submitToken("abc")}>
        save
      </button>
    </div>
  );
}

function renderDeck() {
  return render(
    <DeckProvider>
      <Probe />
    </DeckProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("DeckProvider", () => {
  it("locks the panel when no token is stored and never calls the API", async () => {
    const fetchImpl = mockFetch();
    vi.stubGlobal("fetch", fetchImpl);

    renderDeck();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByTestId("status")).toHaveTextContent("locked");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("starts polling when a token is already stored", async () => {
    localStorage.setItem("homelabdeck_token", "saved");
    const fetchImpl = mockFetch();
    vi.stubGlobal("fetch", fetchImpl);

    renderDeck();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByTestId("status")).toHaveTextContent("ready");
    expect(screen.getByTestId("host")).toHaveTextContent("pi");
    expect(screen.getByTestId("history")).toHaveTextContent("1");
  });

  it("verifies a submitted token, persists it and unlocks the panel", async () => {
    const fetchImpl = mockFetch();
    vi.stubGlobal("fetch", fetchImpl);

    renderDeck();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId("status")).toHaveTextContent("locked");

    fireEvent.click(screen.getByRole("button", { name: "save" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      "/api/host",
      expect.objectContaining({
        headers: expect.objectContaining({ "X-Deck-Token": "abc" }),
      }),
    );
    expect(localStorage.getItem("homelabdeck_token")).toBe("abc");
    expect(screen.getByTestId("status")).toHaveTextContent("ready");
  });

  it("keeps the gate closed and explains a rejected token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 401,
        statusText: "Unauthorized",
        json: async () => ({}),
      }) as Response),
    );

    renderDeck();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    fireEvent.click(screen.getByRole("button", { name: "save" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByTestId("status")).toHaveTextContent("locked");
    expect(screen.getByTestId("error")).toHaveTextContent("Token no válido");
    expect(localStorage.getItem("homelabdeck_token")).toBeNull();
  });
});
