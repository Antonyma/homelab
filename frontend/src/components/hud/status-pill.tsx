import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Level } from "@/lib/levels";
import { StatusLamp } from "./status-lamp";

export function StatusPill({
  level,
  children,
  className,
}: {
  level: Level;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span data-level={level} className={cn("pill", className)}>
      <StatusLamp level={level} />
      {children}
    </span>
  );
}
