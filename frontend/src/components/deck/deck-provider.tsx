"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError, createApi, type DeckApi } from "@/lib/deck/api";
import { ALERTS_MS, MAX_LOG_LINES, REFRESH_MS, SLOW_MS } from "@/lib/deck/config";
import {
  applyAlerts,
  applyFastFeed,
  applySlowFeed,
  initialFeed,
  markFailed,
  type DeckFeed,
  type FastResult,
  type SlowResult,
} from "@/lib/deck/feed";
import {
  appendHistorySample,
  emptyHistory,
  type DeckHistory,
} from "@/lib/deck/history";
import { appendLogLine, parseLogText, type LogKind, type LogLine } from "@/lib/deck/log";
import { createPoller } from "@/lib/deck/poller";
import { persistToken, readStoredToken } from "@/lib/deck/storage";
import type {
  AgentSnapshot,
  AlertsSnapshot,
  AlertItem,
  ContainerLogs,
  ContainersSnapshot,
  DeckSlice,
  HostSnapshot,
  LinksSnapshot,
  StorageSnapshot,
  TailscaleSnapshot,
} from "@/lib/deck/types";

export type DeckAuthStatus = "boot" | "locked" | "ready";

export type DeckContextValue = {
  status: DeckAuthStatus;
  saving: boolean;
  gateError: string;
  submitToken: (raw: string) => Promise<void>;
  host: HostSnapshot | null;
  containers: ContainersSnapshot | null;
  agent: AgentSnapshot | null;
  links: LinksSnapshot | null;
  tail: TailscaleSnapshot | null;
  storage: StorageSnapshot | null;
  alerts: AlertItem[];
  fresh: Record<DeckSlice, number>;
  failed: Record<DeckSlice, boolean>;
  lastFast: number;
  lastFastOk: boolean | null;
  lastSlow: number;
  history: DeckHistory;
  events: LogLine[];
  log: (message: string, kind?: LogKind) => void;
  clearLog: () => void;
  dockerLines: string[];
  logTarget: string;
  setLogTarget: (name: string) => void;
};

const DeckContext = createContext<DeckContextValue | null>(null);

const isAuthError = (error: unknown): boolean => error instanceof ApiError && error.status === 401;

export function DeckProvider({ children }: { children: ReactNode }) {
  const apiRef = useRef<DeckApi | null>(null);
  const [status, setStatus] = useState<DeckAuthStatus>("boot");
  const [saving, setSaving] = useState(false);
  const [gateError, setGateError] = useState("");
  const [feed, setFeed] = useState<DeckFeed>(initialFeed);
  const [history, setHistory] = useState<DeckHistory>(emptyHistory);
  const [events, setEvents] = useState<LogLine[]>([]);
  const [dockerLines, setDockerLines] = useState<string[]>([]);
  const [logTarget, setLogTargetState] = useState("");
  const logTargetRef = useRef("");
  const syncedRef = useRef(false);

  const handleUnauthorized = useCallback(() => {
    apiRef.current = null;
    syncedRef.current = false;
    setStatus("locked");
  }, []);

  const log = useCallback((message: string, kind: LogKind = "") => {
    setEvents((previous) => appendLogLine(previous, { message, kind }, new Date(), MAX_LOG_LINES));
  }, []);

  const clearLog = useCallback(() => {
    setEvents(
      appendLogLine([], { message: "Registro de eventos limpiado." }, new Date(), MAX_LOG_LINES),
    );
  }, []);

  const loadDockerLogs = useCallback(async (name: string) => {
    const api = apiRef.current;
    if (!api || !name) {
      setDockerLines([]);
      return;
    }
    try {
      const data = await api<ContainerLogs>(`/api/containers/${encodeURIComponent(name)}/logs`);
      setDockerLines(parseLogText(data.text));
    } catch (error) {
      const message = isAuthError(error)
        ? "Sesión caducada. Vuelve a introducir el token."
        : `Error al leer el registro: ${(error as Error).message}`;
      setDockerLines([message]);
    }
  }, []);

  const setLogTarget = useCallback(
    (name: string) => {
      logTargetRef.current = name;
      setLogTargetState(name);
      if (name) void loadDockerLogs(name);
      else setDockerLines([]);
    },
    [loadDockerLogs],
  );

  const submitToken = useCallback(
    async (raw: string) => {
      const token = raw.trim();
      if (!token) return;

      setSaving(true);
      setGateError("");
      const candidate = createApi({ token, onUnauthorized: handleUnauthorized });
      try {
        await candidate<HostSnapshot>("/api/host");
        persistToken(window.localStorage, token);
        apiRef.current = candidate;
        setStatus("ready");
        log("Token verificado. Panel conectado.", "ok");
      } catch (error) {
        setGateError(
          isAuthError(error)
            ? "Token no válido. Vuelve a intentarlo."
            : "No se pudo conectar con el panel.",
        );
      } finally {
        setSaving(false);
      }
    },
    [handleUnauthorized, log],
  );

  useEffect(() => {
    const token = readStoredToken(window.localStorage);
    if (!token) {
      setStatus("locked");
      return;
    }
    apiRef.current = createApi({ token, onUnauthorized: handleUnauthorized });
    setStatus("ready");
    setEvents(
      appendLogLine(
        [],
        { message: "Panel iniciado. Sincronizando métricas…", kind: "" },
        new Date(),
        MAX_LOG_LINES,
      ),
    );
  }, [handleUnauthorized]);

  useEffect(() => {
    if (status !== "ready") return;
    const api = apiRef.current;
    if (!api) return;

    const isHidden = () => document.hidden;

    const fast = createPoller({
      intervalMs: REFRESH_MS,
      isHidden,
      run: async () => {
        const jobs = await Promise.allSettled([
          api<HostSnapshot>("/api/host"),
          api<ContainersSnapshot>("/api/containers"),
          api<AgentSnapshot>("/api/agent"),
        ]);
        const now = Date.now();
        const result: FastResult = {};
        const failures: DeckSlice[] = [];
        const slices: Array<keyof FastResult> = ["host", "containers", "agent"];

        jobs.forEach((job, index) => {
          if (job.status === "fulfilled") result[slices[index]] = job.value as never;
          else failures.push(slices[index]);
        });

        setFeed((previous) => {
          const failed = failures.reduce((next, slice) => markFailed(next, slice), previous);
          return applyFastFeed(failed, result, now);
        });

        if (result.host || (result.agent?.online && result.agent.last)) {
          setHistory((previous) => {
            const next = { ...previous };
            if (result.host) {
              next.host = appendHistorySample(
                previous.host,
                { t: now, cpu: result.host.cpu_percent, ram: result.host.ram_percent },
                now,
              );
            }
            if (result.agent?.online && result.agent.last) {
              next.tower = appendHistorySample(
                previous.tower,
                {
                  t: now,
                  cpu: result.agent.last.cpu_percent,
                  ram: result.agent.last.ram_percent,
                },
                now,
              );
            }
            return next;
          });
        }

        if (!syncedRef.current && Object.keys(result).length > 0) {
          syncedRef.current = true;
          log("Sincronización inicial completada.", "ok");
        }
      },
    });

    const slow = createPoller({
      intervalMs: SLOW_MS,
      isHidden,
      run: async () => {
        const jobs = await Promise.allSettled([
          api<LinksSnapshot>("/api/links"),
          api<TailscaleSnapshot>("/api/tailscale"),
          api<StorageSnapshot>("/api/storage"),
        ]);
        const now = Date.now();
        const result: SlowResult = {};
        const failures: DeckSlice[] = [];
        const slices: Array<keyof SlowResult> = ["links", "tail", "storage"];

        jobs.forEach((job, index) => {
          if (job.status === "fulfilled") result[slices[index]] = job.value as never;
          else failures.push(slices[index]);
        });

        setFeed((previous) => {
          const failed = failures.reduce((next, slice) => markFailed(next, slice), previous);
          return applySlowFeed(failed, result, now);
        });

        if (logTargetRef.current) await loadDockerLogs(logTargetRef.current);
      },
    });

    const alerts = createPoller({
      intervalMs: ALERTS_MS,
      isHidden,
      run: async () => {
        try {
          const data = await api<AlertsSnapshot>("/api/alerts");
          setFeed((previous) => applyAlerts(previous, data.items ?? [], Date.now()));
        } catch (error) {
          if (!isAuthError(error)) {
            setFeed((previous) => markFailed(previous, "alerts"));
          }
        }
      },
    });

    const pollers = [fast, slow, alerts];
    const onVisibilityChange = () => {
      for (const poller of pollers) {
        if (document.hidden) poller.pause();
        else poller.resume();
      }
    };

    fast.start();
    slow.start();
    alerts.start();
    document.addEventListener("visibilitychange", onVisibilityChange);
    if (document.hidden) onVisibilityChange();

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      for (const poller of pollers) poller.stop();
    };
  }, [status, loadDockerLogs, log]);

  const value = useMemo<DeckContextValue>(
    () => ({
      status,
      saving,
      gateError,
      submitToken,
      host: feed.host,
      containers: feed.containers,
      agent: feed.agent,
      links: feed.links,
      tail: feed.tail,
      storage: feed.storage,
      alerts: feed.alerts,
      fresh: feed.fresh,
      failed: feed.failed,
      lastFast: feed.lastFast,
      lastFastOk: feed.lastFastOk,
      lastSlow: feed.lastSlow,
      history,
      events,
      log,
      clearLog,
      dockerLines,
      logTarget,
      setLogTarget,
    }),
    [
      status,
      saving,
      gateError,
      submitToken,
      feed.host,
      feed.containers,
      feed.agent,
      feed.links,
      feed.tail,
      feed.storage,
      feed.alerts,
      feed.fresh,
      feed.failed,
      feed.lastFast,
      feed.lastFastOk,
      feed.lastSlow,
      history,
      events,
      log,
      clearLog,
      dockerLines,
      logTarget,
      setLogTarget,
    ],
  );

  return <DeckContext.Provider value={value}>{children}</DeckContext.Provider>;
}

export function useDeck(): DeckContextValue {
  const context = useContext(DeckContext);
  if (!context) throw new Error("useDeck debe usarse dentro de DeckProvider");
  return context;
}
