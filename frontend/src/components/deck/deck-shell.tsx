"use client";

import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { BezelPanel } from "@/components/hud/bezel-panel";
import { Button } from "@/components/ui/button";
import { DECK_SLICES } from "@/lib/deck/feed";
import { formatStamp } from "@/lib/deck/format";
import { buildDeckSummary } from "@/lib/deck/status";
import type { Level } from "@/lib/levels";
import { useDeck, DeckProvider } from "./deck-provider";
import { LogDrawer } from "./log-drawer";
import { Rail } from "./rail";
import { TokenGate } from "./token-gate";
import { Topbar } from "./topbar";
import { SummaryTab } from "./summary-tab";
import { DockerTab } from "./docker-tab";
import { ServiciosTab } from "./servicios-tab";
import { SistemaTab } from "./sistema-tab";

const DECK_TABS = ["summary", "docker", "servicios", "sistema"] as const;
type DeckTab = (typeof DECK_TABS)[number];

const VERDICT: Record<Level, string> = {
  idle: "Leyendo el panel…",
  ok: "Panel operativo",
  warn: "Atención requerida",
  crit: "Incidencia crítica",
  stale: "Datos desactualizados",
};

function Overview({ now }: { now: number }) {
  const deck = useDeck();
  const summary = buildDeckSummary(
    {
      host: deck.host,
      containers: deck.containers,
      agent: deck.agent,
      links: deck.links,
      storage: deck.storage,
      fresh: deck.fresh,
      failed: deck.failed,
    },
    now,
  );
  const online = DECK_SLICES.filter(
    (slice) => deck.fresh[slice] > 0 && !deck.failed[slice],
  ).length;
  const verdict =
    deck.status === "locked"
      ? "Acceso requerido"
      : deck.status === "boot"
        ? "Leyendo el panel…"
        : VERDICT[summary.overall];
  const meta =
    deck.status === "locked"
      ? "Introduce el token para sincronizar las fuentes."
      : deck.lastFast
        ? `${online}/${DECK_SLICES.length} fuentes activas · última lectura ${formatStamp(new Date(deck.lastFast))}`
        : "Esperando la primera lectura.";

  const [activeTab, setActiveTab] = useState<DeckTab>("summary");

  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const current = DECK_TABS.indexOf(activeTab);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();

    const next =
      event.key === "Home"
        ? DECK_TABS[0]
        : event.key === "End"
          ? DECK_TABS[DECK_TABS.length - 1]
          : DECK_TABS[(current + step + DECK_TABS.length) % DECK_TABS.length];
    setActiveTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  return (
    <BezelPanel className="overview-panel" aria-labelledby="deck-heading">
      {/* Navegación entre pestañas */}
      <div
        className="overview__tabs flex gap-2 overflow-x-auto pb-1 sm:pb-0"
        role="tablist"
        aria-label="Vistas del panel"
        onKeyDown={onTabKeyDown}
      >
        <Button
          id="tab-summary"
          type="button"
          role="tab"
          aria-selected={activeTab === "summary"}
          tabIndex={activeTab === "summary" ? 0 : -1}
          variant={activeTab === "summary" ? "default" : "ghost"}
          onClick={() => setActiveTab("summary")}
          size="sm"
          className="whitespace-nowrap"
        >
          RESUMEN
        </Button>
        <Button
          id="tab-docker"
          type="button"
          role="tab"
          aria-selected={activeTab === "docker"}
          tabIndex={activeTab === "docker" ? 0 : -1}
          variant={activeTab === "docker" ? "default" : "ghost"}
          onClick={() => setActiveTab("docker")}
          size="sm"
          className="whitespace-nowrap"
        >
          DOCKER
        </Button>
        <Button
          id="tab-servicios"
          type="button"
          role="tab"
          aria-selected={activeTab === "servicios"}
          tabIndex={activeTab === "servicios" ? 0 : -1}
          variant={activeTab === "servicios" ? "default" : "ghost"}
          onClick={() => setActiveTab("servicios")}
          size="sm"
          className="whitespace-nowrap"
        >
          SERVICIOS
        </Button>
        <Button
          id="tab-sistema"
          type="button"
          role="tab"
          aria-selected={activeTab === "sistema"}
          tabIndex={activeTab === "sistema" ? 0 : -1}
          variant={activeTab === "sistema" ? "default" : "ghost"}
          onClick={() => setActiveTab("sistema")}
          size="sm"
          className="whitespace-nowrap"
        >
          SISTEMA
        </Button>
      </div>

      {/* Contenido de las pestañas */}
      <div role="tabpanel" id="deck-tabpanel" aria-labelledby={`tab-${activeTab}`}>
        {activeTab === "summary" ? (
          <SummaryTab />
        ) : activeTab === "docker" ? (
          <DockerTab />
        ) : activeTab === "servicios" ? (
          <ServiciosTab links={deck.links} tail={deck.tail} />
        ) : (
          <SistemaTab storage={deck.storage} />
        )}
      </div>
    </BezelPanel>
  );
}

function ShellContent() {
  const deck = useDeck();
  const [clock, setClock] = useState("--:--:--");
  const [now, setNow] = useState(0);
  const [logOpen, setLogOpen] = useState(false);

  useEffect(() => {
    const tick = () => {
      const date = new Date();
      setClock(formatStamp(date));
      setNow(date.getTime());
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((event.target as HTMLElement | null)?.tagName ?? "")) {
        return;
      }
      setLogOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <a className="skip-link" href="#main">
        Saltar al contenido
      </a>
      <Topbar clock={clock} logOpen={logOpen} onToggleLog={() => setLogOpen((open) => !open)} />
      <main id="main" className="deck-shell">
        <div className="deck-layout">
          <div className="deck-main">
            <Overview now={now} />
          </div>
          <Rail now={now} />
        </div>
      </main>
      <LogDrawer
        open={logOpen}
        now={now}
        containers={deck.containers?.items}
        onToggle={() => setLogOpen((open) => !open)}
        onClose={() => setLogOpen(false)}
      />
      <TokenGate />
    </>
  );
}

export function DeckShell() {
  return (
    <DeckProvider>
      <ShellContent />
    </DeckProvider>
  );
}
