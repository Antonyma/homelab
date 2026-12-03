"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { defaultHidden, readHiddenContainers, writeHiddenContainers } from "@/lib/deck/hidden";
import type { Catalog } from "@/lib/deck/types";

const storage = (): Storage | null => (typeof window === "undefined" ? null : window.localStorage);

/** Contenedores ocultos: preferencia guardada o, si no hay, los del catálogo. */
export function useHiddenContainers(catalog: Catalog | null): {
  hidden: ReadonlySet<string>;
  toggle: (name: string) => void;
} {
  const [stored, setStored] = useState<Set<string> | null>(null);

  useEffect(() => {
    setStored(readHiddenContainers(storage()));
  }, []);

  const defaults = useMemo(() => defaultHidden(catalog), [catalog]);
  const hidden = stored ?? defaults;

  const toggle = useCallback(
    (name: string) => {
      setStored((previous) => {
        const next = new Set(previous ?? defaults);
        if (next.has(name)) next.delete(name);
        else next.add(name);
        writeHiddenContainers(storage(), next);
        return next;
      });
    },
    [defaults],
  );

  return { hidden, toggle };
}
