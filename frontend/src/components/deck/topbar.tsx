"use client";

import { StatusPill } from "@/components/hud/status-pill";
import { Button } from "@/components/ui/button";
import { linkStatus } from "@/lib/deck/status";
import { APP_VERSION } from "@/lib/version";
import { useDeck } from "./deck-provider";

export function Topbar({
  clock,
  logOpen,
  onToggleLog,
}: {
  clock: string;
  logOpen: boolean;
  onToggleLog: () => void;
}) {
  const deck = useDeck();
  const link = linkStatus({ lastFast: deck.lastFast, lastFastOk: deck.lastFastOk });

  return (
    <header className="topbar">
      <div className="topbar__brand">
        <span aria-hidden="true" className="topbar__mark">
          ◈
        </span>
        <h1 className="topbar__name">Homelab Deck</h1>
        <span className="topbar__ver num">{APP_VERSION}</span>
      </div>
      <div className="topbar__status">
        <StatusPill level={link.level}>{link.label}</StatusPill>
        <time className="clock" dateTime={clock === "--:--:--" ? undefined : clock}>
          {clock}
        </time>
        <Button
          id="logBtn"
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={logOpen}
          aria-controls="logDrawer"
          onClick={onToggleLog}
        >
          Registro
        </Button>
      </div>
    </header>
  );
}
