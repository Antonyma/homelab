import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Skeleton } from "./skeleton";

export type NoticeTone = "loading" | "empty" | "error";

/** Estados homogéneos de carga, vacío y error para cualquier bloque del panel. */
export function Notice({
  tone,
  title,
  children,
  rows = 3,
  className,
}: {
  tone: NoticeTone;
  title?: string;
  children?: ReactNode;
  rows?: number;
  className?: string;
}) {
  if (tone === "loading") {
    return (
      <div className={cn("notice", className)} data-tone="loading" role="status">
        <span className="sr-only">{title ?? "Cargando…"}</span>
        {Array.from({ length: rows }, (_, index) => (
          <Skeleton key={index} className="notice__bar" />
        ))}
      </div>
    );
  }
  return (
    <div className={cn("notice", className)} data-tone={tone} role={tone === "error" ? "alert" : undefined}>
      {title ? <strong className="notice__title">{title}</strong> : null}
      {children ? <p className="notice__text">{children}</p> : null}
    </div>
  );
}
