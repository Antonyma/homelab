import { cn } from "@/lib/cn";
import type { Level } from "@/lib/levels";

export type StatusLampProps = {
  level: Level;
  label?: string;
  className?: string;
};

export function StatusLamp({ level, label, className }: StatusLampProps) {
  const a11y = label
    ? ({ role: "img", "aria-label": label } as const)
    : ({ "aria-hidden": true } as const);

  return <span {...a11y} data-level={level} className={cn("lamp", className)} />;
}
