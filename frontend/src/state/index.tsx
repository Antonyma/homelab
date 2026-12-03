"use client";

import type { ReactNode } from "react";
import { AuthProvider } from "./auth";
import { EventLogProvider } from "./event-log";
import { FeedProvider } from "./feed";

/**
 * Tres contextos separados: el registro de eventos y la sesión cambian poco,
 * el feed cada 2 s. Así un evento nuevo no re-renderiza las pestañas y un
 * poll no re-renderiza el formulario de acceso.
 */
export function DeckProvider({ children }: { children: ReactNode }) {
  return (
    <EventLogProvider>
      <AuthProvider>
        <FeedProvider>{children}</FeedProvider>
      </AuthProvider>
    </EventLogProvider>
  );
}

export { useAuth, isAuthError, type AuthValue, type DeckAuthStatus } from "./auth";
export { useEventLog, type EventLogValue } from "./event-log";
export { useFeed, type FeedValue } from "./feed";
