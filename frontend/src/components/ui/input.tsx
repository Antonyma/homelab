import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export type InputProps = ComponentProps<"input">;

/** Campo de texto con el estilo HUD (React 19: `ref` llega como prop). */
export function Input({ className, type = "text", ...props }: InputProps) {
  return <input type={type} data-slot="input" className={cn("field__input", className)} {...props} />;
}
