import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Level } from "@/lib/levels";

export type KeyValueItem = { label: string; value: ReactNode; level?: Level; mono?: boolean };

/** Lista de datos secundarios (dt/dd agrupados: HTML válido y legible por lectores). */
export function KeyValues({ items, className }: { items: KeyValueItem[]; className?: string }) {
  return (
    <dl className={cn("kv", className)}>
      {items.map((item) => (
        <div className="kv__row" key={item.label}>
          <dt className="kv__label">{item.label}</dt>
          <dd className="kv__value num" data-level={item.level} data-mono={item.mono ? "true" : undefined}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
