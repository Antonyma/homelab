"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "./button";

/**
 * Acción destructiva en dos pasos: el primer clic arma el botón durante
 * unos segundos y el segundo ejecuta. Sin diálogos modales del navegador.
 */
export function ConfirmButton({
  onConfirm,
  confirmLabel = "¿Confirmar?",
  timeoutMs = 4000,
  children,
  disabled,
  ...props
}: Omit<ButtonProps, "onClick"> & {
  onConfirm: () => void;
  confirmLabel?: ReactNode;
  timeoutMs?: number;
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), timeoutMs);
    return () => clearTimeout(timer);
  }, [armed, timeoutMs]);

  useEffect(() => {
    if (disabled) setArmed(false);
  }, [disabled]);

  return (
    <Button
      {...props}
      disabled={disabled}
      data-armed={armed ? "true" : undefined}
      aria-label={armed && props["aria-label"] ? `Confirmar: ${props["aria-label"]}` : props["aria-label"]}
      variant={armed ? "danger" : props.variant}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
        }
      }}
    >
      {armed ? confirmLabel : children}
      <span role="status" className="sr-only">
        {armed ? "Pulsa de nuevo para confirmar" : ""}
      </span>
    </Button>
  );
}
