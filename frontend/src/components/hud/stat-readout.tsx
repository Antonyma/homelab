import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function StatReadout({
  value,
  label,
  unit = "",
}: {
  value: number;
  label?: string;
  unit?: string;
}) {
  return (
    <dl className="text-center">
      {label && <dt className="block text-xs text-muted-foreground">{label}</dt>}
      <dd className="text-lg font-semibold">
        {value.toFixed(1)}{unit}
      </dd>
    </dl>
  );
}
