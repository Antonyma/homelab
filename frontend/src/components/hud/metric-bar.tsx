import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function MetricBar({
  value,
  label,
  unit = "",
}: {
  value: number;
  label?: string;
  unit?: string;
}) {
  const levelClass = value > 80 ? "bg-red-500" : value > 60 ? "bg-yellow-500" : "bg-green-500";

  return (
    <dl className="text-center">
      {label && <dt className="block text-xs text-muted-foreground">{label}</dt>}
      <div className={clsx("relative h-6 w-full overflow-hidden rounded bg-slate-800", "readouts")}>
        <div
          className={clsx(
            "absolute inset-y-0 left-0 transition-all duration-500 ease-out",
            levelClass,
          )}
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
      <dd className="mt-1 text-lg font-semibold" aria-valuetext={`${value.toFixed(1)}${unit}`}>
        {value.toFixed(1)}{unit}
      </dd>
    </dl>
  );
}
