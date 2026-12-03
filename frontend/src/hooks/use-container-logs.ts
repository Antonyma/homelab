"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LOGS_MS } from "@/lib/deck/config";
import { parseLogText } from "@/lib/deck/log";
import { createPoller, type Poller } from "@/lib/deck/poller";
import type { ContainerLogs } from "@/lib/deck/types";
import { useAuth } from "@/state";

export type ContainerLogsState = {
  lines: string[];
  error: string;
  loading: boolean;
  refresh: () => void;
};

/**
 * Logs de un contenedor, consultados solo mientras el componente que los
 * muestra está montado, `enabled` es true y la pestaña es visible.
 */
export function useContainerLogs(name: string | null, enabled = true, tail = 120): ContainerLogsState {
  const { api } = useAuth();
  const [lines, setLines] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const pollerRef = useRef<Poller | null>(null);

  useEffect(() => {
    setLines([]);
    setError("");
    if (!api || !name || !enabled) return;

    let cancelled = false;
    setLoading(true);
    const poller = createPoller({
      intervalMs: LOGS_MS,
      isHidden: () => document.hidden,
      run: async () => {
        try {
          const data = await api<ContainerLogs>(
            `/api/containers/${encodeURIComponent(name)}/logs?lines=${tail}`,
          );
          if (cancelled) return;
          setLines(parseLogText(data.text));
          setError("");
        } catch (caught) {
          if (!cancelled) setError((caught as Error).message);
        } finally {
          if (!cancelled) setLoading(false);
        }
      },
    });
    pollerRef.current = poller;
    poller.start();
    return () => {
      cancelled = true;
      poller.stop();
      pollerRef.current = null;
    };
  }, [api, name, enabled, tail]);

  const refresh = useCallback(() => pollerRef.current?.start(), []);
  return { lines, error, loading, refresh };
}
