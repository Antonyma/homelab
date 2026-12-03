"use client";

import { LogOut, ScrollText } from "lucide-react";
import { StatusPill } from "@/components/hud/status-pill";
import { Button } from "@/components/ui/button";
import { useDeckSummary } from "@/hooks/use-deck-summary";
import { linkStatus } from "@/lib/deck/status";
import type { Level } from "@/lib/levels";
import { APP_VERSION } from "@/lib/version";
import { useAuth, useFeed } from "@/state";
import { Clock } from "./clock";

export const VERDICT: Record<Level, string> = {
  idle: "Leyendo el panel…",
  ok: "Todo operativo",
  warn: "Atención requerida",
  crit: "Incidencia crítica",
  stale: "Datos desactualizados",
};

export function Topbar({ logOpen, onToggleLog }: { logOpen: boolean; onToggleLog: () => void }) {
  const { status, logout } = useAuth();
  const { lastFast, lastFastOk } = useFeed();
  const { summary } = useDeckSummary();
  const link = linkStatus({ lastFast, lastFastOk });
  const verdictLevel: Level = status === "ready" ? summary.overall : "idle";

  return (
    <header className="topbar">
      <div className="topbar__brand">
        <span aria-hidden="true" className="topbar__mark">
          ◈
        </span>
        <h1 className="topbar__name">Homelab Deck</h1>
        <span className="topbar__ver num">{APP_VERSION}</span>
      </div>

      <p className="topbar__verdict" data-level={verdictLevel} aria-live="polite">
        {status === "locked" ? "Acceso requerido" : VERDICT[verdictLevel]}
      </p>

      <div className="topbar__status">
        <StatusPill level={link.level} className="topbar__link">
          {link.label}
        </StatusPill>
        <Clock />
        <Button
          type="button"
          variant={logOpen ? "outline" : "ghost"}
          size="sm"
          aria-expanded={logOpen}
          aria-controls="logDrawer"
          onClick={onToggleLog}
        >
          <ScrollText aria-hidden="true" />
          <span className="topbar__btn-text">Registro</span>
        </Button>
        {status === "ready" ? (
          <Button type="button" variant="ghost" size="sm" onClick={logout} title="Cerrar sesión">
            <LogOut aria-hidden="true" />
            <span className="topbar__btn-text">Salir</span>
          </Button>
        ) : null}
      </div>
    </header>
  );
}
