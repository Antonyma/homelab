import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, createApi, type FetchImpl } from "./api";

const jsonResponse = (body: unknown, status = 200): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? "OK" : "Error",
    json: async () => body,
  }) as Response;

afterEach(() => {
  vi.useRealTimers();
});

describe("createApi", () => {
  it("sends the deck token and returns parsed JSON", async () => {
    const fetchImpl = vi.fn<FetchImpl>(async () => jsonResponse({ cpu_percent: 12 }));
    const api = createApi({ token: "secret", fetchImpl });

    await expect(api<{ cpu_percent: number }>("/api/host")).resolves.toEqual({ cpu_percent: 12 });
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [path, init] = fetchImpl.mock.calls[0];
    expect(path).toBe("/api/host");
    expect(init?.headers).toMatchObject({ "X-Deck-Token": "secret" });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("notifies on 401 and rejects with a typed error", async () => {
    const onUnauthorized = vi.fn();
    const api = createApi({
      token: "bad",
      fetchImpl: async () => jsonResponse({ detail: "Token inválido" }, 401),
      onUnauthorized,
    });

    await expect(api("/api/host")).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("rejects non-2xx responses with their status", async () => {
    const api = createApi({
      token: "secret",
      fetchImpl: async () => jsonResponse({ detail: "boom" }, 503),
    });

    await expect(api("/api/host")).rejects.toBeInstanceOf(ApiError);
    await expect(api("/api/host")).rejects.toMatchObject({ status: 503 });
    // El detalle de FastAPI se muestra tal cual en lugar del código HTTP.
    await expect(api("/api/host")).rejects.toMatchObject({ message: "boom" });
  });

  it("wraps network failures in an ApiError", async () => {
    const api = createApi({
      token: "secret",
      fetchImpl: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    await expect(api("/api/host")).rejects.toMatchObject({ name: "ApiError", message: "Failed to fetch" });
  });

  it("aborts and reports a timeout", async () => {
    vi.useFakeTimers();
    const fetchImpl: FetchImpl = (_path, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    const api = createApi({ token: "secret", fetchImpl, timeoutMs: 1000 });

    const pending = api("/api/host");
    const assertion = expect(pending).rejects.toMatchObject({
      name: "ApiError",
      message: "Tiempo de espera agotado",
    });
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
  });
});
