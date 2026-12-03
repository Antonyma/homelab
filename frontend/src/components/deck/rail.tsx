"use client";

import { BezelPanel } from "@/components/hud/bezel-panel";
import { Notice } from "@/components/hud/notice";
import { StatusLamp } from "@/components/hud/status-lamp";
import { StatusPill } from "@/components/hud/status-pill";
import { useNow } from "@/hooks/use-now";
import { STALE_MS, STALE_TICK_MS } from "@/lib/deck/config";
import { formatRel } from "@/lib/deck/format";
import { ALERT_LEVEL, activeSources, isStale } from "@/lib/deck/status";
import { DECK_SLICES } from "@/lib/deck/feed";
import type { DeckSlice } from "@/lib/deck/types";
import { LEVEL_LABEL, type Level } from "@/lib/levels";
import { useFeed } from "@/state";

const SOURCE_LABEL: Record<DeckSlice, string> = {
  host: "Raspberry Pi",
  containers: "Docker",
  agent: "Torre (agente)",
  links: "Accesos HTTP",
  tail: "Tailscale",
  storage: "Almacenamiento",
  alerts: "Alertas",
};

const SOURCE_LIMIT: Record<DeckSlice, number> = {
  host: STALE_MS.fast,
  containers: STALE_MS.fast,
  agent: STALE_MS.fast,
  links: STALE_MS.slow,
  tail: STALE_MS.slow,
  storage: STALE_MS.slow,
  alerts: STALE_MS.alerts,
};

function AlertsPanel({ now }: { now: number }) {
  const { alerts, fresh, failed } = useFeed();
  const loaded = fresh.alerts > 0;
  const stale = isStale(fresh.alerts, now, STALE_MS.alerts, failed.alerts);
  const critical = alerts.filter((alert) => alert.level === "critical").length;
  const countLevel: Level = !loaded ? "idle" : critical ? "crit" : alerts.length ? "warn" : "ok";

  return (
    <BezelPanel className="rail-panel" aria-labelledby="rail-alerts">
      <div className="rail-panel__head">
        <h2 id="rail-alerts">Vigilancia</h2>
        <StatusPill level={stale && loaded ? "stale" : countLevel}>
          {loaded ? `${alerts.length} ${alerts.length === 1 ? "alerta" : "alertas"}` : "—"}
        </StatusPill>
      </div>
      {!loaded ? (
        failed.alerts ? (
          <Notice tone="error" title="Sin lectura de alertas">
            El backend no respondió a /api/alerts.
          </Notice>
        ) : (
          <Notice tone="loading" rows={2} title="Revisando alertas…" />
        )
      ) : alerts.length === 0 ? (
        <p className="rail-ok">
          <StatusLamp level="ok" /> Sin incidencias activas
        </p>
      ) : (
        <ul className="alert-list" aria-live="polite">
          {alerts.map((alert) => {
            const since = Date.parse(alert.since);
            const level = ALERT_LEVEL[alert.level] ?? "idle";
            return (
              <li key={alert.id} className="alert-item" data-level={alert.level}>
                <div className="alert-item__head">
                  <StatusLamp level={level} label={LEVEL_LABEL[level]} />
                  <strong>{alert.title}</strong>
                  {Number.isFinite(since) && now ? (
                    <time dateTime={alert.since}>{formatRel(now - since)}</time>
                  ) : null}
                </div>
                {alert.detail ? <p>{alert.detail}</p> : null}
              </li>
            );
          })}
        </ul>
      )}
    </BezelPanel>
  );
}

function QrPanel() {
  const { catalog } = useFeed();
  const targets = catalog?.qr ?? [];
  if (catalog && targets.length === 0) return null;

  return (
    <BezelPanel className="rail-panel" aria-labelledby="rail-qr">
      <div className="rail-panel__head">
        <h2 id="rail-qr">Acceso rápido</h2>
        <span className="rail-panel__meta">Escanea y abre</span>
      </div>
      {!catalog ? (
        <Notice tone="loading" rows={2} />
      ) : (
        <div className="qr-list">
          {targets.map((target) => (
            <a className="qr-card" key={target.key} href={target.url} target="_blank" rel="noopener noreferrer">
              <span className="qr-card__plate">
                {/* QR modules must stay pixel-perfect: plain img, no next/image. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="qr-card__img"
                  src={`/api/qr/${encodeURIComponent(target.key)}`}
                  alt={`Código QR de ${target.label}`}
                  width={92}
                  height={92}
                  loading="lazy"
                />
              </span>
              <span className="qr-card__text">
                <span className="qr-card__label">{target.label}</span>
                <span className="qr-card__url">{target.url.replace(/^https?:\/\//, "")}</span>
              </span>
            </a>
          ))}
        </div>
      )}
    </BezelPanel>
  );
}

function SourcesPanel({ now }: { now: number }) {
  const { fresh, failed } = useFeed();
  const online = activeSources(fresh, failed);

  return (
    <BezelPanel className="rail-panel" aria-labelledby="rail-sources">
      <div className="rail-panel__head">
        <h2 id="rail-sources">Fuentes</h2>
        <span className="rail-panel__num num">
          {online}/{DECK_SLICES.length}
        </span>
      </div>
      <ul className="source-list">
        {DECK_SLICES.map((slice) => {
          const level: Level = !fresh[slice]
            ? failed[slice]
              ? "crit"
              : "idle"
            : isStale(fresh[slice], now, SOURCE_LIMIT[slice], failed[slice])
              ? "stale"
              : "ok";
          return (
            <li key={slice} className="source-row" data-level={level}>
              <StatusLamp level={level} />
              <span className="source-row__label">{SOURCE_LABEL[slice]}</span>
              <span className="source-row__value num">
                {fresh[slice] && now ? formatRel(now - fresh[slice]) : failed[slice] ? "error" : "—"}
              </span>
            </li>
          );
        })}
      </ul>
    </BezelPanel>
  );
}

export function Rail() {
  const now = useNow(STALE_TICK_MS);
  return (
    <aside className="deck-rail" aria-label="Estado lateral del panel">
      <AlertsPanel now={now} />
      <QrPanel />
      <SourcesPanel now={now} />
    </aside>
  );
}
