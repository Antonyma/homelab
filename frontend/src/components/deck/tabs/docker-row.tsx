"use client";

import { ChevronDown, ExternalLink, Eye, EyeOff, Play, RotateCw, Square } from "lucide-react";
import { memo } from "react";
import { KeyValues } from "@/components/hud/key-values";
import { Meter } from "@/components/hud/meter";
import { Notice } from "@/components/hud/notice";
import { StatusLamp } from "@/components/hud/status-lamp";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { useContainerDetail } from "@/hooks/use-container-detail";
import { useContainerLogs } from "@/hooks/use-container-logs";
import { formatDateTime, formatPercent } from "@/lib/deck/format";
import { classifyLogLine } from "@/lib/deck/log";
import type { CatalogContainer, ContainerAction, ContainerItem } from "@/lib/deck/types";
import type { Level } from "@/lib/levels";

type DockerRowProps = {
  item: ContainerItem;
  meta: CatalogContainer | null;
  hidden: boolean;
  expanded: boolean;
  pending: ContainerAction | null;
  statsAvailable: boolean;
  onToggleExpand: (name: string) => void;
  onToggleHidden: (name: string) => void;
  onAction: (name: string, action: ContainerAction) => void;
};

const PENDING_LABEL: Record<ContainerAction, string> = {
  start: "Arrancando…",
  stop: "Deteniendo…",
  restart: "Reiniciando…",
};

function rowLevel(item: ContainerItem, pending: ContainerAction | null): Level {
  if (pending) return "idle";
  if (!item.running) return "warn";
  if (/unhealthy/i.test(item.state)) return "crit";
  if (/restarting/i.test(item.state)) return "warn";
  return "ok";
}

function DockerDetail({ item }: { item: ContainerItem }) {
  // Se vuelve a pedir la ficha cuando cambia el estado (arranque, parada…).
  const { detail, error } = useContainerDetail(item.name, item.state);
  const logs = useContainerLogs(item.name, true, 60);

  return (
    <div className="docker-detail" id={`detail-${item.name}`}>
      {error ? (
        <Notice tone="error" title="No se pudo leer docker inspect">
          {error}
        </Notice>
      ) : !detail ? (
        <Notice tone="loading" rows={2} />
      ) : (
        <KeyValues
          className="kv--grid"
          items={[
            { label: "ID", value: detail.id, mono: true },
            { label: "Imagen", value: detail.image, mono: true },
            {
              label: "Salud",
              value: detail.health ?? "sin healthcheck",
              level: detail.health === "unhealthy" ? "crit" : detail.health === "healthy" ? "ok" : undefined,
            },
            { label: "Arrancado", value: detail.running ? formatDateTime(detail.started_at) : "—" },
            {
              label: "Reinicios",
              value: String(detail.restart_count),
              level: detail.restart_count > 5 ? "warn" : undefined,
            },
            { label: "Política", value: detail.restart_policy ?? "no" },
            { label: "Puertos", value: detail.ports.join(", ") || "—", mono: true },
            { label: "Redes", value: detail.networks.join(", ") || "—", mono: true },
            { label: "Compose", value: detail.compose ?? "—" },
            { label: "Volúmenes", value: String(detail.mounts) },
          ]}
        />
      )}
      <div className="docker-detail__logs">
        <span className="hud-label">docker logs · últimas 60 líneas</span>
        <pre className="logview logview--inline" role="log" aria-live="off" tabIndex={0}>
          {logs.error ? (
            <span className="logline" data-kind="err">
              {logs.error}
            </span>
          ) : logs.lines.length === 0 ? (
            <span className="logline">{logs.loading ? "Leyendo…" : "Sin salida."}</span>
          ) : (
            logs.lines.map((line, index) => (
              <span className="logline" data-kind={classifyLogLine(line)} key={index}>
                {line}
              </span>
            ))
          )}
        </pre>
      </div>
    </div>
  );
}

function DockerRowImpl({
  item,
  meta,
  hidden,
  expanded,
  pending,
  statsAvailable,
  onToggleExpand,
  onToggleHidden,
  onAction,
}: DockerRowProps) {
  const label = meta?.label ?? item.name;
  const level = rowLevel(item, pending);
  const busy = pending !== null;

  return (
    <li className="docker-row" data-expanded={expanded ? "true" : undefined} data-hidden={hidden ? "true" : undefined}>
      <div className="docker-row__main">
        <button
          type="button"
          className="docker-row__toggle"
          aria-expanded={expanded}
          aria-controls={`detail-${item.name}`}
          onClick={() => onToggleExpand(item.name)}
        >
          <ChevronDown aria-hidden="true" className="docker-row__chev" />
          <span className="docker-row__icon" aria-hidden="true">
            {meta?.icon ?? "▣"}
          </span>
          <span className="docker-row__names">
            <span className="docker-row__label">{label}</span>
            <span className="docker-row__sub num">
              {label !== item.name ? `${item.name} · ` : ""}
              {item.image}
            </span>
          </span>
        </button>

        <span className="docker-row__state" data-level={level}>
          <StatusLamp level={level} />
          <span>{pending ? PENDING_LABEL[pending] : item.state}</span>
        </span>

        <span className="docker-row__stats">
          {item.running && statsAvailable ? (
            <>
              <span className="mini-meter">
                <span className="mini-meter__label">CPU</span>
                <Meter label={`CPU de ${label}`} value={item.cpu_percent} size="sm" warnAt={70} critAt={90} />
                <span className="mini-meter__value num">{formatPercent(item.cpu_percent)}</span>
              </span>
              <span className="mini-meter">
                <span className="mini-meter__label">RAM</span>
                <Meter label={`RAM de ${label}`} value={item.mem_percent} size="sm" warnAt={70} critAt={90} />
                <span className="mini-meter__value num">{formatPercent(item.mem_percent)}</span>
              </span>
            </>
          ) : (
            <span className="docker-row__nostats">{item.running ? "sin estadísticas" : "detenido"}</span>
          )}
        </span>

        <span className="docker-row__actions">
          {meta?.url ? (
            <Button asChild variant="ghost" size="icon" title={`Abrir ${label}`}>
              <a href={meta.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${label}`}>
                <ExternalLink />
              </a>
            </Button>
          ) : (
            <span className="docker-row__actions-spacer" aria-hidden="true" />
          )}
          {item.running ? (
            <>
              <ConfirmButton
                variant="ghost"
                size="sm"
                disabled={busy}
                onConfirm={() => onAction(item.name, "restart")}
                aria-label={`Reiniciar ${label}`}
                confirmLabel="¿Reiniciar?"
              >
                <RotateCw aria-hidden="true" />
                <span className="btn-text">Reiniciar</span>
              </ConfirmButton>
              <ConfirmButton
                variant="ghost"
                size="sm"
                disabled={busy}
                onConfirm={() => onAction(item.name, "stop")}
                aria-label={`Detener ${label}`}
                confirmLabel="¿Detener?"
              >
                <Square aria-hidden="true" />
                <span className="btn-text">Detener</span>
              </ConfirmButton>
            </>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => onAction(item.name, "start")}
              aria-label={`Arrancar ${label}`}
            >
              <Play aria-hidden="true" />
              <span className="btn-text">Arrancar</span>
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onToggleHidden(item.name)}
            aria-pressed={hidden}
            aria-label={hidden ? `Mostrar ${label} en Visibles` : `Ocultar ${label} de Visibles`}
            title={hidden ? "Mostrar en Visibles" : "Ocultar de Visibles"}
          >
            {hidden ? <EyeOff /> : <Eye />}
          </Button>
        </span>
      </div>

      {expanded ? <DockerDetail item={item} /> : null}
    </li>
  );
}

/** Cada poll trae objetos nuevos: se compara por contenido para no repintar filas iguales. */
export const DockerRow = memo(
  DockerRowImpl,
  (prev, next) =>
    prev.item.name === next.item.name &&
    prev.item.state === next.item.state &&
    prev.item.running === next.item.running &&
    prev.item.image === next.item.image &&
    prev.item.cpu_percent === next.item.cpu_percent &&
    prev.item.mem_percent === next.item.mem_percent &&
    prev.meta === next.meta &&
    prev.hidden === next.hidden &&
    prev.expanded === next.expanded &&
    prev.pending === next.pending &&
    prev.statsAvailable === next.statsAvailable &&
    prev.onToggleExpand === next.onToggleExpand &&
    prev.onToggleHidden === next.onToggleHidden &&
    prev.onAction === next.onAction,
);
