"use client";

import { useCallback, useState } from "react";
import { ACTION_TIMEOUT_MS } from "@/lib/deck/config";
import type { ContainerAction } from "@/lib/deck/types";
import { useAuth, useEventLog, useFeed } from "@/state";

const VERB: Record<ContainerAction, { doing: string; done: string; verb: string }> = {
  start: { doing: "Arrancando", done: "arrancado", verb: "arrancar" },
  stop: { doing: "Deteniendo", done: "detenido", verb: "detener" },
  restart: { doing: "Reiniciando", done: "reiniciado", verb: "reiniciar" },
};

/** start/stop/restart con estado pendiente por contenedor y registro en el log. */
export function useContainerAction(): {
  pending: Readonly<Record<string, ContainerAction>>;
  run: (name: string, action: ContainerAction, label?: string) => Promise<boolean>;
} {
  const { api } = useAuth();
  const { log } = useEventLog();
  const { refreshFast } = useFeed();
  const [pending, setPending] = useState<Record<string, ContainerAction>>({});

  const run = useCallback(
    async (name: string, action: ContainerAction, label = name) => {
      if (!api) return false;
      setPending((previous) => ({ ...previous, [name]: action }));
      log(`${VERB[action].doing} ${label}…`);
      try {
        await api(`/api/containers/${encodeURIComponent(name)}/${action}`, {
          method: "POST",
          timeoutMs: ACTION_TIMEOUT_MS,
        });
        log(`${label} ${VERB[action].done}.`, "ok");
        return true;
      } catch (error) {
        log(`No se pudo ${VERB[action].verb} ${label}: ${(error as Error).message}`, "err");
        return false;
      } finally {
        setPending(({ [name]: _done, ...rest }) => rest);
        refreshFast();
      }
    },
    [api, log, refreshFast],
  );

  return { pending, run };
}
