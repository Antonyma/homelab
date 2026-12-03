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

export type ApiInit = RequestInit & { timeoutMs?: number };

export type DeckApi = <T>(path: string, init?: ApiInit) => Promise<T>;

/** FastAPI devuelve `{"detail": "..."}`; se muestra ese texto en lugar del código. */
async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    const detail = (body as { detail?: unknown } | null)?.detail;
    if (typeof detail === "string" && detail) return detail;
  } catch {
    // Cuerpo vacío o no JSON: se usa el estado HTTP.
  }
  return `${response.status} ${response.statusText}`.trim();
}

export function createApi({
  token,
  fetchImpl = (input, init) => fetch(input, init),
  timeoutMs = REQUEST_TIMEOUT_MS,
  onUnauthorized,
}: ApiOptions): DeckApi {
  return async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
    const { timeoutMs: requestTimeout = timeoutMs, ...requestInit } = init;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), requestTimeout);
    try {
      const response = await fetchImpl(path, {
        ...requestInit,
        signal: controller.signal,
        headers: {
          "X-Deck-Token": token,
          ...(requestInit.headers as Record<string, string> | undefined),
        },
      });

      if (response.status === 401) {
        onUnauthorized?.();
        throw new ApiError("Token rechazado", 401);
      }
      if (!response.ok) {
        throw new ApiError(await errorMessage(response), response.status);
      }
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if ((error as { name?: string } | null)?.name === "AbortError") {
        throw new ApiError("Tiempo de espera agotado");
      }
      throw new ApiError(error instanceof Error ? error.message : "Error de red");
    } finally {
      clearTimeout(timer);
    }
  };
}
