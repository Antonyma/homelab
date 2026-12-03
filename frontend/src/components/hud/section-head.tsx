import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Cabecera de bloque: título técnico a la izquierda, estado o metadatos a la derecha. */
export function SectionHead({
  id,
  title,
  aside,
  as: Heading = "h3",
  className,
}: {
  id?: string;
  title: ReactNode;
  aside?: ReactNode;
  as?: "h2" | "h3";
  className?: string;
}) {
  return (
    <header className={cn("section-head", className)}>
      <Heading id={id} className="section-head__title">
        {title}
      </Heading>
      {aside ? <div className="section-head__aside">{aside}</div> : null}
    </header>
  );
}
