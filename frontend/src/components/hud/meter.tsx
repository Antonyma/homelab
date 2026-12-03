import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { clamp, levelPct, type Level } from "@/lib/levels";

export type MeterProps = Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  label: string;
  /** Porcentaje 0–100; null o NaN = sin datos. */
  value: number | null | undefined;
  level?: Level;
  valueText?: string;
  warnAt?: number;
  critAt?: number;
  size?: "sm" | "md";
};

export function Meter({
  label,
  value,
  level,
  valueText,
  warnAt,
  critAt,
  size = "md",
  className,
  ...rest
}: MeterProps) {
  const numeric = value == null || !Number.isFinite(Number(value)) ? null : Number(value);
  const pct = numeric == null ? 0 : clamp(numeric);
  const resolved: Level = level ?? (numeric == null ? "stale" : levelPct(numeric, warnAt, critAt));
  const text = valueText ?? (numeric == null ? "sin datos" : `${Math.round(pct)} %`);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={numeric == null ? undefined : Math.round(pct)}
      aria-valuetext={text}
      data-level={resolved}
      data-size={size}
      className={cn("meter", className)}
      {...rest}
    >
      <span className="meter__track" aria-hidden="true">
        {/* El relleno ocupa todo el carril y se escala: animación por transform, sin reflow. */}
        <span className="meter__fill" style={{ transform: `scaleX(${pct / 100})` }} />
      </span>
    </div>
  );
}
