"use client";

import { useEffect, useState } from "react";

/**
 * Marca de tiempo que se actualiza cada `intervalMs`. Úsalo solo en el
 * componente que lo necesita: el reloj de 1 s no debe re-renderizar el panel.
 */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
