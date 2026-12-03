import { Meter } from "./meter";
import { clsx } from "clsx";

export function Readout({
  value,
  label,
  unit = "",
}: {
  value: number;
  label?: string;
  unit?: string;
}) {
  const numericValue = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;

  return (
    <dl className="text-center">
      {label && <dt className="block text-xs text-muted-foreground">{label}</dt>}
      <div className={clsx("relative h-6 w-full overflow-hidden rounded bg-slate-800", "readouts")}>
        <Meter
          label={label ?? ""}
          value={numericValue}
          level="ok"
          aria-label={label ?? undefined}
          aria-valuenow={numericValue}
          aria-valuemin={0}
          aria-valuemax={100}
          className={clsx("h-full", {
            "bg-red-500": value > 80,
            "bg-yellow-500": value > 60 && value <= 80,
            "bg-green-500": value <= 60,
          })}
        />
      </div>
      <dd className="mt-1 text-lg font-semibold">
        {value.toFixed(1)}{unit}
      </dd>
    </dl>
  );
}
