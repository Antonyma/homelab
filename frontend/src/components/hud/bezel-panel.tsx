import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/cn";
import { CornerMarks } from "./corner-marks";

export type BezelPanelProps = ComponentPropsWithoutRef<"section"> & {
  /** Chamfered top-left / bottom-right corners. Reserve for instrument-level panels. */
  bezel?: boolean;
  /** ┌ ┐ └ ┘ marks. Automatically suppressed on chamfered corners. */
  corners?: boolean;
  tone?: "panel" | "raised";
};

export function BezelPanel({
  bezel = true,
  corners = true,
  tone = "panel",
  className,
  children,
  ...rest
}: BezelPanelProps) {
  return (
    <section
      data-bezel={String(bezel)}
      data-corners={String(corners)}
      data-tone={tone}
      className={cn("panel", className)}
      {...rest}
    >
      {corners ? <CornerMarks /> : null}
      {children}
    </section>
  );
}
