import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Level } from "@/lib/levels";

/**
 * Componente para mostrar badges de latencia HTTP con estados visuales.
 * 
 * @param level - Nivel de latencia: "ok", "warn", o "crit" basado en milisegundos
 * @param ms - Valor de latencia en milisegundos (opcional, se usa para determinar el nivel)
 * @param children - Contenido opcional dentro del badge
 * @param className - Clases CSS adicionales
 */
export function LatencyBadge({
  level = "ok",
  ms,
  children,
  className,
}: {
  level?: Level;
  ms?: number | null;
  children?: ReactNode;
  className?: string;
}) {
  // Si no se proporciona nivel explícitamente y hay valor de ms, calcularlo
  if (level === "ok" && ms !== undefined) {
    const latency = Number(ms);
    if (latency == null || Number.isNaN(latency)) return <span className={cn("badge badge-neutral", className)}>—</span>;
    
    // Umbral: >50ms warn, >100ms crit
    if (latency > 100) level = "crit";
    else if (latency > 50) level = "warn";
  }

  const label = {
    ok: "OK",
    warn: ">50ms",
    crit: ">100ms",
    stale: "SIN DATOS",
    idle: "INACTIVO",
  }[level];

  return (
    <span data-level={level} className={cn("badge badge-sm px-2 py-0.5 rounded-full", className)}>
      {label}
      {children && children}
    </span>
  );
}
