"use client";

import { ChevronDown } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useContainerLogs } from "@/hooks/use-container-logs";
import { containerLabel } from "@/lib/deck/containers";
import { classifyLogLine } from "@/lib/deck/log";
import { useEventLog, useFeed } from "@/state";

/** Distancia (px) al final por debajo de la cual se sigue la cola del registro. */
const STICK_THRESHOLD = 24;

export function LogDrawer({
  open,
  onToggle,
  onClose,
}: {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const { events, clearLog } = useEventLog();
  const { containers, catalog } = useFeed();
  const [target, setTarget] = useState("");
  const viewRef = useRef<HTMLPreElement>(null);
  const stickRef = useRef(true);
  const logs = useContainerLogs(target || null, open);

  // Solo cambia cuando cambian los nombres, no en cada poll de 2 s.
  const names = (containers?.items ?? []).map((item) => item.name).join("|");
  const options = useMemo(
    () =>
      (names ? names.split("|") : [])
        .map((name) => ({ name, label: containerLabel(name, catalog) }))
        .sort((a, b) => a.label.localeCompare(b.label, "es")),
    [names, catalog],
  );

  const dockerMode = Boolean(target);
  const lineCount = dockerMode ? logs.lines.length : events.length;

  // Sigue la cola solo si el usuario no ha subido a leer líneas anteriores.
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (open && view && stickRef.current) view.scrollTop = view.scrollHeight;
  }, [open, events, logs.lines, target]);

  const onScroll = () => {
    const view = viewRef.current;
    if (view) stickRef.current = view.scrollHeight - view.scrollTop - view.clientHeight < STICK_THRESHOLD;
  };

  return (
    <section id="logDrawer" className="logbar" data-open={open ? "true" : "false"} aria-label="Registro">
      <div className="logbar__head">
        <button type="button" className="logbar__toggle" aria-expanded={open} aria-controls="logbarBody" onClick={onToggle}>
          <ChevronDown aria-hidden="true" className="logbar__chev" />
          Registro {dockerMode ? `· ${containerLabel(target, catalog)}` : "de eventos"}
          <span className="logbar__count num">{lineCount}</span>
        </button>
        {open ? (
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cerrar
          </Button>
        ) : null}
      </div>

      {open ? (
        <div className="logbar__body" id="logbarBody">
          <div className="logbar__tools">
            <label className="sr-only" htmlFor="logTarget">
              Origen del registro
            </label>
            <select
              id="logTarget"
              className="logsel"
              value={target}
              onChange={(event) => {
                stickRef.current = true;
                setTarget(event.target.value);
              }}
            >
              <option value="">Eventos del panel</option>
              {options.map((option) => (
                <option value={option.name} key={option.name}>
                  {option.label}
                </option>
              ))}
            </select>
            {dockerMode ? (
              <Button type="button" variant="ghost" size="sm" onClick={logs.refresh}>
                Actualizar
              </Button>
            ) : (
              <Button type="button" variant="ghost" size="sm" onClick={clearLog}>
                Limpiar
              </Button>
            )}
            {dockerMode ? <span className="logbar__hint">docker logs --tail 120 · cada 5 s</span> : null}
          </div>

          <pre className="logview" role="log" aria-live={dockerMode ? "off" : "polite"} ref={viewRef} onScroll={onScroll} tabIndex={0}>
            {dockerMode ? (
              logs.error ? (
                <span className="logline" data-kind="err">
                  No se pudo leer el registro: {logs.error}
                </span>
              ) : logs.loading && logs.lines.length === 0 ? (
                <span className="logline">Leyendo docker logs…</span>
              ) : logs.lines.length === 0 ? (
                <span className="logline">El contenedor no ha escrito nada todavía.</span>
              ) : (
                logs.lines.map((line, index) => (
                  <span className="logline" data-kind={classifyLogLine(line)} key={index}>
                    {line}
                  </span>
                ))
              )
            ) : events.length === 0 ? (
              <span className="logline">Sin eventos registrados.</span>
            ) : (
              events.map((line) => (
                <span className="logline" data-kind={line.kind} key={line.id}>
                  <time className="num">{line.time}</time>
                  {line.message}
                </span>
              ))
            )}
          </pre>
        </div>
      ) : null}
    </section>
  );
}
