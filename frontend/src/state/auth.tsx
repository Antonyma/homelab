"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, createApi, type DeckApi } from "@/lib/deck/api";
import { clearStoredToken, persistToken, readStoredToken } from "@/lib/deck/storage";
import { useEventLog } from "./event-log";

export type DeckAuthStatus = "boot" | "locked" | "ready";

export type AuthValue = {
  status: DeckAuthStatus;
  saving: boolean;
  gateError: string;
  api: DeckApi | null;
  submitToken: (raw: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthValue | null>(null);

export const isAuthError = (error: unknown): boolean => error instanceof ApiError && error.status === 401;

const storage = (): Storage | null => (typeof window === "undefined" ? null : window.localStorage);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { log } = useEventLog();
  const [status, setStatus] = useState<DeckAuthStatus>("boot");
  const [saving, setSaving] = useState(false);
  const [gateError, setGateError] = useState("");
  const [api, setApi] = useState<DeckApi | null>(null);

  const lock = useCallback((message: string) => {
    clearStoredToken(storage());
    setApi(null);
    setGateError(message);
    setStatus("locked");
  }, []);

  const handleUnauthorized = useCallback(() => {
    lock("La sesión ha caducado o el token ha cambiado. Vuelve a introducirlo.");
  }, [lock]);

  const logout = useCallback(() => {
    lock("");
    log("Sesión cerrada.", "warn");
  }, [lock, log]);

  const submitToken = useCallback(
    async (raw: string) => {
      const token = raw.trim();
      if (!token) {
        setGateError("Introduce el token.");
        return;
      }
      setSaving(true);
      setGateError("");
      // Sin onUnauthorized: un token incorrecto en el formulario no es una sesión caducada.
      const candidate = createApi({ token });
      try {
        await candidate("/api/catalog");
        persistToken(storage(), token);
        setApi(() => createApi({ token, onUnauthorized: handleUnauthorized }));
        setStatus("ready");
        log("Token verificado. Panel conectado.", "ok");
      } catch (error) {
        setGateError(
          isAuthError(error)
            ? "Token no válido. Revisa DECK_TOKEN en backend/.env."
            : `No se pudo conectar con el panel (${(error as Error).message}).`,
        );
      } finally {
        setSaving(false);
      }
    },
    [handleUnauthorized, log],
  );

  useEffect(() => {
    const token = readStoredToken(storage());
    if (!token) {
      setStatus("locked");
      return;
    }
    // Optimista: si el token ya no vale, el primer 401 bloquea el panel.
    setApi(() => createApi({ token, onUnauthorized: handleUnauthorized }));
    setStatus("ready");
    log("Panel iniciado. Sincronizando métricas…");
  }, [handleUnauthorized, log]);

  const value = useMemo<AuthValue>(
    () => ({ status, saving, gateError, api, submitToken, logout }),
    [status, saving, gateError, api, submitToken, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return context;
}
