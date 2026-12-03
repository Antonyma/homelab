"use client";

import { useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { CONTAINER_META } from "@/lib/deck/config";
import { formatStamp } from "@/lib/deck/format";
import { classifyLogLine } from "@/lib/deck/log";
import { useDeck } from "./deck-provider";

export function LogDrawer({
  open,
  now,
  onToggle,
  onClose,
  containers = [],
}: {
  open: boolean;
  now: number;
  onToggle: () => void;
  onClose: () => void;
  containers?: Array<{ name?: string }>;
}) {
  const { events, dockerLines, logTarget, setLogTarget, clearLog } = useDeck();
  const viewRef = useRef<HTMLPreElement>(null);

  const sortedContainers = useMemo(
    () => [...containers].sort((a, b) => (a.name || "").localeCompare(b.name || "")),
    [containers],
  );

  useEffect(() => {
    if (!open) return;
    const view = viewRef.current;
    if (view) view.scrollTop = view.scrollHeight;
  }, [open, events, dockerLines, sortedContainers]);

  const dockerMode = Boolean(logTarget);

  return (
    <div id="logDrawer" className={open ? "logbar is-open" : "logbar"}>
      <div className="logbar__head">
        <button
          id="logToggle"
          type="button"
          className="logbar__toggle"
          aria-expanded={open}
          aria-controls="logbarBody"
          onClick={onToggle}
        >
          <span aria-hidden="true" className="logbar__chev">
            ▲
          </span>
          Registro de eventos
          <span className="num">{dockerMode ? dockerLines.length : events.length}</span>
        </button>
        <div className="logbar__actions">
          <span className="rail-panel__meta num">{formatStamp(new Date(now))}</span>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cerrar
          </Button>
        </div>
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
              value={logTarget}
              onChange={(event) => setLogTarget(event.target.value)}
            >
              <option value="">Eventos del panel</option>
              {containers.map((container) => {
                const name = container.name ?? "";
                return (
                  <option value={name} key={name}>
                    {CONTAINER_META[name]?.label ?? name}
                  </option>
                );
              })}
            </select>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearLog}
              disabled={dockerMode}
            >
              Limpiar
            </Button>
          </div>

          <pre className="logview" role="log" aria-live="polite" ref={viewRef}>
            {dockerMode ? (
              <>
                <span className="logline num">[{formatStamp(new Date(now))}] docker logs · {logTarget}</span>
                {dockerLines.map((line, index) => (
                  <span
                    className="logline"
                    data-kind={classifyLogLine(line)}
                    key={`${index}-${line}`}
                  >
                    {line}
                  </span>
                ))}
              </>
            ) : events.length === 0 ? (
              <span className="logline">Sin eventos registrados.</span>
            ) : (
              events.map((line) => (
                <span className="logline num" data-kind={line.kind} key={line.id}>
                  <time>{line.time}</time>
                  {line.message}
                </span>
              ))
            )}
          </pre>
        </div>
      ) : null}
    </div>
  );
}
