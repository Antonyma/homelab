"use client";

import { useCallback, useEffect, useState } from "react";
import { DeckProvider } from "@/state";
import { DeckTabs } from "./deck-tabs";
import { LogDrawer } from "./log-drawer";
import { Rail } from "./rail";
import { TokenGate } from "./token-gate";
import { Topbar } from "./topbar";

function ShellContent() {
  const [logOpen, setLogOpen] = useState(false);
  const toggleLog = useCallback(() => setLogOpen((open) => !open), []);
  const closeLog = useCallback(() => setLogOpen(false), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const tag = (event.target as HTMLElement | null)?.tagName ?? "";
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag)) return;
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
      <Topbar logOpen={logOpen} onToggleLog={toggleLog} />
      <main id="main" className="deck-shell" data-log-open={logOpen ? "true" : undefined}>
        <div className="deck-layout">
          <div className="deck-main">
            <DeckTabs />
          </div>
          <Rail />
        </div>
      </main>
      <LogDrawer open={logOpen} onToggle={toggleLog} onClose={closeLog} />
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
