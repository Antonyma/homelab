"use client";

import { useMemo } from "react";
import { STALE_TICK_MS } from "@/lib/deck/config";
import { buildDeckSummary, type DeckSummary } from "@/lib/deck/status";
import { useFeed } from "@/state";
import { useNow } from "./use-now";

/** Resumen de estado memoizado; la frescura se reevalúa cada STALE_TICK_MS. */
export function useDeckSummary(): { summary: DeckSummary; now: number } {
  const feed = useFeed();
  const now = useNow(STALE_TICK_MS);
  const { host, containers, agent, links, storage, fresh, failed } = feed;
  const summary = useMemo(
    () => buildDeckSummary({ host, containers, agent, links, storage, fresh, failed }, now || Date.now()),
    [host, containers, agent, links, storage, fresh, failed, now],
  );
  return { summary, now };
}
