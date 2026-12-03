"use client";

import { formatStamp } from "@/lib/deck/format";
import { useNow } from "@/hooks/use-now";

/** Único componente que se re-renderiza cada segundo. */
export function Clock() {
  const now = useNow(1000);
  if (!now) {
    return (
      <span className="clock num" aria-hidden="true">
        --:--:--
      </span>
    );
  }
  const date = new Date(now);
  return (
    <time className="clock num" dateTime={date.toISOString()} aria-label="Hora local">
      {formatStamp(date)}
    </time>
  );
}
