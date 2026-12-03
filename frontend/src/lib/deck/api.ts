import { REQUEST_TIMEOUT_MS } from "./config";

export type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

export class ApiError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export type ApiOptions = {
  token: string;
  fetchImpl?: FetchImpl;
  timeoutMs?: number;
  onUnauthorized?: () => void;
};

export type DeckApi = <T>(path: string, init?: RequestInit) => Promise<T>;

export function createApi({
  token,
  fetchImpl = fetch,
  timeoutMs = REQUEST_TIMEOUT_MS,
  onUnauthorized,
}: ApiOptions): DeckApi {
  return async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(path, {
        ...init,
        signal: controller.signal,
        headers: {
          "X-Deck-Token": token,
          ...(init.headers as Record<string, string> | undefined),
        },
      });

      if (response.status === 401) {
        onUnauthorized?.();
        throw new ApiError("Token rechazado", 401);
      }
      if (!response.ok) {
        throw new ApiError(`${response.status} ${response.statusText}`, response.status);
      }
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if ((error as { name?: string } | null)?.name === "AbortError") {
        throw new ApiError("Tiempo de espera agotado");
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };
}
