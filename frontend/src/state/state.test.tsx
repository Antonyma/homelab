import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { host } from "@/test/fixtures";
import { DeckProvider, useAuth, useEventLog, useFeed } from "./index";

function json(body: unknown, status = 200): Response {
  return {
    ok: status < 400,
    status,
    statusText: status === 401 ? "Unauthorized" : "OK",
    json: async () => body,
  } as Response;
}

function mockFetch() {
  return vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes("/api/host")) return json(host);
    if (url.includes("/api/containers")) return json({ available: true, items: [] });
    if (url.includes("/api/agent")) return json({ online: false, age_seconds: null, last: null });
    if (url.includes("/api/catalog")) return json({ containers: {}, qr: [] });
    if (url.includes("/api/links")) return json({ items: [], down: 0 });
    if (url.includes("/api/tailscale")) return json({ available: true, hosts: [], peers: [], funnel_hosts: [] });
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
  const { status, submitToken, gateError, logout } = useAuth();
  const { host: current, history, catalog } = useFeed();
  const { events } = useEventLog();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="host">{current?.hostname ?? "-"}</span>
      <span data-testid="history">{history.host.length}</span>
      <span data-testid="catalog">{catalog ? "yes" : "no"}</span>
      <span data-testid="error">{gateError}</span>
      <span data-testid="events">{events.map((event) => event.message).join("|")}</span>
      <button type="button" onClick={() => void submitToken("abc")}>
        save
      </button>
      <button type="button" onClick={logout}>
        logout
      </button>
    </div>
  );
}

async function flush() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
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
    render(<DeckProvider><Probe /></DeckProvider>);
    await flush();

    expect(screen.getByTestId("status")).toHaveTextContent("locked");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("starts polling and loads the catalog when a token is already stored", async () => {
    localStorage.setItem("homelabdeck_token", "saved");
    vi.stubGlobal("fetch", mockFetch());
    render(<DeckProvider><Probe /></DeckProvider>);
    await flush();

    expect(screen.getByTestId("status")).toHaveTextContent("ready");
    expect(screen.getByTestId("host")).toHaveTextContent("pi");
    expect(screen.getByTestId("history")).toHaveTextContent("1");
    expect(screen.getByTestId("catalog")).toHaveTextContent("yes");
    expect(screen.getByTestId("events")).toHaveTextContent("Sincronización inicial completada.");
  });

  it("verifies a submitted token, persists it and unlocks the panel", async () => {
    const fetchImpl = mockFetch();
    vi.stubGlobal("fetch", fetchImpl);
    render(<DeckProvider><Probe /></DeckProvider>);
    await flush();

    fireEvent.click(screen.getByRole("button", { name: "save" }));
    await flush();

    expect(fetchImpl).toHaveBeenCalledWith(
      "/api/catalog",
      expect.objectContaining({ headers: expect.objectContaining({ "X-Deck-Token": "abc" }) }),
    );
    expect(localStorage.getItem("homelabdeck_token")).toBe("abc");
    expect(screen.getByTestId("status")).toHaveTextContent("ready");
  });

  it("keeps the gate closed and explains a rejected token", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ detail: "no" }, 401)));
    render(<DeckProvider><Probe /></DeckProvider>);
    await flush();

    fireEvent.click(screen.getByRole("button", { name: "save" }));
    await flush();

    expect(screen.getByTestId("status")).toHaveTextContent("locked");
    expect(screen.getByTestId("error")).toHaveTextContent("Token no válido");
    expect(localStorage.getItem("homelabdeck_token")).toBeNull();
  });

  it("forgets a stored token that the API rejects and stops polling", async () => {
    localStorage.setItem("homelabdeck_token", "old");
    const fetchImpl = vi.fn(async () => json({ detail: "no" }, 401));
    vi.stubGlobal("fetch", fetchImpl);
    render(<DeckProvider><Probe /></DeckProvider>);
    await flush();

    expect(screen.getByTestId("status")).toHaveTextContent("locked");
    expect(screen.getByTestId("error")).toHaveTextContent("caducado");
    expect(localStorage.getItem("homelabdeck_token")).toBeNull();

    const calls = fetchImpl.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(fetchImpl.mock.calls.length).toBe(calls);
  });

  it("logs out, clears the token and resets the feed", async () => {
    localStorage.setItem("homelabdeck_token", "saved");
    vi.stubGlobal("fetch", mockFetch());
    render(<DeckProvider><Probe /></DeckProvider>);
    await flush();
    expect(screen.getByTestId("host")).toHaveTextContent("pi");

    fireEvent.click(screen.getByRole("button", { name: "logout" }));
    await flush();

    expect(screen.getByTestId("status")).toHaveTextContent("locked");
    expect(screen.getByTestId("host")).toHaveTextContent("-");
    expect(localStorage.getItem("homelabdeck_token")).toBeNull();
  });
});
