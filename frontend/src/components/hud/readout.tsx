import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/deck/format";
import { levelPct, type Level } from "@/lib/levels";
import { Meter } from "./meter";

export type ReadoutProps = {
  label: string;
  value: number | null | undefined;
  /** Texto ya formateado; por defecto `N %`. Se ignora si no hay dato. */
  display?: string;
  level?: Level;
  /** Valor que representa el 100 % del medidor (p. ej. 100 °C). */
  scaleMax?: number;
  warnAt?: number;
  critAt?: number;
  hint?: ReactNode;
  className?: string;
};

const finite = (value: number | null | undefined): number | null =>
  value == null || !Number.isFinite(Number(value)) ? null : Number(value);

/** Lectura principal de un instrumento: etiqueta, cifra grande y medidor. Nunca inventa un 0. */
export function Readout({
  label,
  value,
  display,
  level,
  scaleMax = 100,
  warnAt,
  critAt,
  hint,
  className,
}: ReadoutProps) {
  const numeric = finite(value);
  const text = numeric == null ? "—" : (display ?? `${formatNumber(numeric)} %`);
  const resolved: Level = numeric == null ? "stale" : (level ?? levelPct(numeric, warnAt, critAt));

  return (
    <div className={cn("readout", className)} data-level={resolved}>
      <span className="readout__label" aria-hidden="true">
        {label}
      </span>
      <span className="readout__value num" data-level={resolved} aria-hidden="true">
        {text}
      </span>
      <Meter
        label={label}
        value={numeric == null ? null : (numeric / scaleMax) * 100}
        level={resolved}
        valueText={text}
        size="sm"
      />
      {hint ? <span className="readout__hint">{hint}</span> : null}
    </div>
  );
}
