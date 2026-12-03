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
import type { DeckApi } from "@/lib/deck/api";
import { ALERTS_MS, REFRESH_MS, SLOW_MS } from "@/lib/deck/config";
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
import { appendHistorySample, emptyHistory, type DeckHistory } from "@/lib/deck/history";
import { createPoller, type Poller } from "@/lib/deck/poller";
import type {
  AgentSnapshot,
  AlertsSnapshot,
  Catalog,
  ContainersSnapshot,
  DeckSlice,
  HostSnapshot,
  LinksSnapshot,
  StorageSnapshot,
  TailscaleSnapshot,
} from "@/lib/deck/types";
import { isAuthError, useAuth } from "./auth";
import { useEventLog } from "./event-log";

export type FeedValue = DeckFeed & {
  history: DeckHistory;
  catalog: Catalog | null;
  /** Fuerza una lectura inmediata de host/contenedores/agente (tras una acción). */
  refreshFast: () => void;
};

const FeedContext = createContext<FeedValue | null>(null);

type Job<K extends string> = { key: K; path: string };

/** Lanza las peticiones en paralelo y separa lo recibido de lo que falló. */
async function settle<R extends object>(
  api: DeckApi,
  jobs: ReadonlyArray<Job<Extract<keyof R, string>>>,
): Promise<{ result: R; failures: Array<Extract<keyof R, string>> }> {
  const settled = await Promise.allSettled(jobs.map((job) => api<unknown>(job.path)));
  const result = {} as R;
  const failures: Array<Extract<keyof R, string>> = [];
  settled.forEach((outcome, index) => {
    const { key } = jobs[index];
    if (outcome.status === "fulfilled") (result as Record<string, unknown>)[key] = outcome.value;
    else if (!isAuthError(outcome.reason)) failures.push(key);
  });
  return { result, failures };
}

const FAST_JOBS: ReadonlyArray<Job<keyof FastResult>> = [
  { key: "host", path: "/api/host" },
  { key: "containers", path: "/api/containers" },
  { key: "agent", path: "/api/agent" },
];

const SLOW_JOBS: ReadonlyArray<Job<keyof SlowResult>> = [
  { key: "links", path: "/api/links" },
  { key: "tail", path: "/api/tailscale" },
  { key: "storage", path: "/api/storage" },
];

const withFailures = (feed: DeckFeed, failures: DeckSlice[]): DeckFeed =>
  failures.reduce((next, slice) => markFailed(next, slice), feed);

export function FeedProvider({ children }: { children: ReactNode }) {
  const { api } = useAuth();
  const { log } = useEventLog();
  const [feed, setFeed] = useState<DeckFeed>(initialFeed);
  const [history, setHistory] = useState<DeckHistory>(emptyHistory);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const fastRef = useRef<Poller | null>(null);

  useEffect(() => {
    if (!api) return;
    let synced = false;
    let catalogLoaded = false;
    const isHidden = () => document.hidden;

    const loadCatalog = async () => {
      if (catalogLoaded) return;
      try {
        setCatalog(await api<Catalog>("/api/catalog"));
        catalogLoaded = true;
      } catch {
        // Sin catálogo se muestran los nombres técnicos; se reintenta en el poll lento.
      }
    };

    const fast = createPoller({
      intervalMs: REFRESH_MS,
      isHidden,
      run: async () => {
        const { result, failures } = await settle<FastResult>(api, FAST_JOBS);
        const now = Date.now();
        setFeed((previous) => applyFastFeed(withFailures(previous, failures), result, now));

        const towerSample = result.agent?.online ? result.agent.last : null;
        if (result.host || towerSample) {
          setHistory((previous) => ({
            host: result.host
              ? appendHistorySample(
                  previous.host,
                  { t: now, cpu: result.host.cpu_percent, ram: result.host.ram_percent },
                  now,
                )
              : previous.host,
            tower: towerSample
              ? appendHistorySample(
                  previous.tower,
                  { t: now, cpu: towerSample.cpu_percent, ram: towerSample.ram_percent },
                  now,
                )
              : previous.tower,
          }));
        }

        if (!synced && Object.keys(result).length > 0) {
          synced = true;
          log("Sincronización inicial completada.", "ok");
        }
      },
    });

    const slow = createPoller({
      intervalMs: SLOW_MS,
      isHidden,
      run: async () => {
        const [{ result, failures }] = await Promise.all([settle<SlowResult>(api, SLOW_JOBS), loadCatalog()]);
        const now = Date.now();
        setFeed((previous) => applySlowFeed(withFailures(previous, failures), result, now));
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
          if (!isAuthError(error)) setFeed((previous) => markFailed(previous, "alerts"));
        }
      },
    });

    const pollers = [fast, slow, alerts];
    fastRef.current = fast;
    const onVisibilityChange = () => {
      for (const poller of pollers) {
        if (document.hidden) poller.pause();
        else poller.resume();
      }
    };

    for (const poller of pollers) poller.start();
    document.addEventListener("visibilitychange", onVisibilityChange);
    if (document.hidden) onVisibilityChange();

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      for (const poller of pollers) poller.stop();
      fastRef.current = null;
      // Al cambiar de sesión no se mezclan datos de la anterior.
      setFeed(initialFeed());
      setHistory(emptyHistory());
    };
  }, [api, log]);

  const refreshFast = useCallback(() => {
    // Con la pestaña oculta no se reanuda el poller: lo hará visibilitychange.
    if (typeof document !== "undefined" && document.hidden) return;
    fastRef.current?.start();
  }, []);

  const value = useMemo<FeedValue>(
    () => ({ ...feed, history, catalog, refreshFast }),
    [feed, history, catalog, refreshFast],
  );
  return <FeedContext.Provider value={value}>{children}</FeedContext.Provider>;
}

export function useFeed(): FeedValue {
  const context = useContext(FeedContext);
  if (!context) throw new Error("useFeed debe usarse dentro de FeedProvider");
  return context;
}
