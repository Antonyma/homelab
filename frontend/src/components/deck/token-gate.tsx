"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { BezelPanel } from "@/components/hud/bezel-panel";
import { Button } from "@/components/ui/button";
import { useDeck } from "./deck-provider";

export function TokenGate() {
  const { status, saving, gateError, submitToken } = useDeck();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [token, setToken] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (status === "locked" && !dialog.open) dialog.showModal();
    else if (status !== "locked" && dialog.open) dialog.close();
  }, [status]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitToken(token);
  };

  return (
    <dialog
      id="gate"
      ref={dialogRef}
      className="gate"
      aria-labelledby="gateTitle"
      aria-describedby="gateText"
      onCancel={(event) => event.preventDefault()}
    >
      <BezelPanel className="gate__box" aria-label="Acceso al panel">
        <form id="gateForm" onSubmit={onSubmit}>
          <p className="gate__eyebrow">Acceso</p>
          <h2 id="gateTitle" className="gate__title">
            Homelab Deck
          </h2>
          <p id="gateText" className="gate__text">
            Introduce el token del panel para continuar.
          </p>
          <label className="field">
            <span className="field__label">Token</span>
            <input
              id="tokenInput"
              className="field__input"
              type="password"
              placeholder="Token"
              autoComplete="off"
              spellCheck={false}
              value={token}
              onChange={(event) => setToken(event.target.value)}
            />
          </label>
          <p className="gate__error" id="gateError" role="alert">
            {gateError}
          </p>
          <Button id="tokenSave" type="submit" className="w-full" disabled={saving}>
            {saving ? "Verificando…" : "Entrar"}
          </Button>
        </form>
      </BezelPanel>
    </dialog>
  );
}
