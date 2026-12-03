"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { BezelPanel } from "@/components/hud/bezel-panel";
import { StatusLamp } from "@/components/hud/status-lamp";
import { useDeckSummary } from "@/hooks/use-deck-summary";
import type { Level } from "@/lib/levels";
import { DockerTab } from "./tabs/docker-tab";
import { ServicesTab } from "./tabs/services-tab";
import { SummaryTab } from "./tabs/summary-tab";
import { SystemTab } from "./tabs/system-tab";

export const DECK_TABS = ["resumen", "docker", "servicios", "sistema"] as const;
export type DeckTab = (typeof DECK_TABS)[number];

const TAB_LABEL: Record<DeckTab, string> = {
  resumen: "Resumen",
  docker: "Docker",
  servicios: "Servicios",
  sistema: "Sistema",
};

const isTab = (value: string): value is DeckTab => (DECK_TABS as readonly string[]).includes(value);

export function DeckTabs() {
  const [active, setActive] = useState<DeckTab>("resumen");
  const tabRefs = useRef<Partial<Record<DeckTab, HTMLButtonElement | null>>>({});
  const { summary } = useDeckSummary();

  // La pestaña vive en el hash (#docker): se puede enlazar y sobrevive a recargas.
  useEffect(() => {
    const fromHash = () => {
      const hash = window.location.hash.slice(1);
      if (isTab(hash)) setActive(hash);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const select = useCallback((tab: DeckTab, focus = false) => {
    setActive(tab);
    window.history.replaceState(null, "", tab === "resumen" ? window.location.pathname : `#${tab}`);
    if (focus) tabRefs.current[tab]?.focus();
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = DECK_TABS.indexOf(active);
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    let next: DeckTab | null = null;
    if (event.key in moves) next = DECK_TABS[(index + moves[event.key] + DECK_TABS.length) % DECK_TABS.length];
    else if (event.key === "Home") next = DECK_TABS[0];
    else if (event.key === "End") next = DECK_TABS[DECK_TABS.length - 1];
    if (!next) return;
    event.preventDefault();
    select(next, true);
  };

  const tabLevel: Record<DeckTab, Level> = {
    resumen: summary.overall,
    docker: summary.docker.level,
    servicios: summary.services.level,
    sistema: summary.backups.level,
  };

  return (
    <BezelPanel className="deck-tabs" aria-labelledby="deck-heading">
      <h2 id="deck-heading" className="sr-only">
        Panel de operaciones
      </h2>
      <div className="tablist" role="tablist" aria-label="Vistas del panel" onKeyDown={onKeyDown}>
        {DECK_TABS.map((tab) => (
          <button
            key={tab}
            ref={(node) => {
              tabRefs.current[tab] = node;
            }}
            id={`tab-${tab}`}
            type="button"
            role="tab"
            className="tab"
            aria-selected={active === tab}
            aria-controls="deck-panel"
            tabIndex={active === tab ? 0 : -1}
            onClick={() => select(tab)}
          >
            <StatusLamp level={tabLevel[tab]} />
            {TAB_LABEL[tab]}
          </button>
        ))}
      </div>

      <div className="tabpanel" role="tabpanel" id="deck-panel" aria-labelledby={`tab-${active}`} tabIndex={0}>
        {active === "resumen" ? <SummaryTab summary={summary} onNavigate={select} /> : null}
        {active === "docker" ? <DockerTab /> : null}
        {active === "servicios" ? <ServicesTab /> : null}
        {active === "sistema" ? <SystemTab /> : null}
      </div>
    </BezelPanel>
  );
}
