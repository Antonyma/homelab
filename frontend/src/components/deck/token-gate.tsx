"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { BezelPanel } from "@/components/hud/bezel-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/state";

export function TokenGate() {
  const { status, saving, gateError, submitToken } = useAuth();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [token, setToken] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (status === "locked" && !dialog.open) {
      dialog.showModal?.();
      inputRef.current?.focus();
    } else if (status !== "locked" && dialog.open) {
      dialog.close();
      setToken("");
    }
  }, [status]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitToken(token);
  };

  return (
    <dialog
      ref={dialogRef}
      className="gate"
      aria-labelledby="gateTitle"
      aria-describedby="gateText"
      onCancel={(event) => event.preventDefault()}
    >
      <BezelPanel className="gate__box">
        <form onSubmit={onSubmit} noValidate>
          <p className="gate__eyebrow">Acceso restringido</p>
          <h2 id="gateTitle" className="gate__title">
            Homelab Deck
          </h2>
          <p id="gateText" className="gate__text">
            Introduce el token del panel (<code>DECK_TOKEN</code> en <code>backend/.env</code>). Se guarda solo en este
            navegador.
          </p>
          <label className="field">
            <span className="field__label">Token</span>
            <Input
              ref={inputRef}
              type="password"
              autoComplete="current-password"
              spellCheck={false}
              value={token}
              aria-invalid={gateError ? true : undefined}
              aria-describedby="gateError"
              onChange={(event) => setToken(event.target.value)}
            />
          </label>
          <p className="gate__error" id="gateError" role="alert">
            {gateError}
          </p>
          <Button type="submit" variant="default" size="lg" className="w-full" disabled={saving || !token.trim()}>
            {saving ? "Verificando…" : "Entrar"}
          </Button>
        </form>
      </BezelPanel>
    </dialog>
  );
}
