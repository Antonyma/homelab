"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { MAX_LOG_LINES } from "@/lib/deck/config";
import { appendLogLine, type LogKind, type LogLine } from "@/lib/deck/log";

export type EventLogValue = {
  events: LogLine[];
  log: (message: string, kind?: LogKind) => void;
  clearLog: () => void;
};

const EventLogContext = createContext<EventLogValue | null>(null);

export function EventLogProvider({ children }: { children: ReactNode }) {
  const [events, setEvents] = useState<LogLine[]>([]);

  const log = useCallback((message: string, kind: LogKind = "") => {
    setEvents((previous) => appendLogLine(previous, { message, kind }, new Date(), MAX_LOG_LINES));
  }, []);

  const clearLog = useCallback(() => {
    setEvents(appendLogLine([], { message: "Registro de eventos limpiado." }, new Date(), MAX_LOG_LINES));
  }, []);

  const value = useMemo(() => ({ events, log, clearLog }), [events, log, clearLog]);
  return <EventLogContext.Provider value={value}>{children}</EventLogContext.Provider>;
}

export function useEventLog(): EventLogValue {
  const context = useContext(EventLogContext);
  if (!context) throw new Error("useEventLog debe usarse dentro de EventLogProvider");
  return context;
}
