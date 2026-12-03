"use client";

import { BezelPanel } from "@/components/hud/bezel-panel";
import { StatusPill } from "@/components/hud/status-pill";
import { QR_TARGETS, STALE_MS } from "@/lib/deck/config";
import { DECK_SLICES } from "@/lib/deck/feed";
import { formatRel, formatStamp } from "@/lib/deck/format";
import { buildDeckSummary, isStale } from "@/lib/deck/status";
import { LEVEL_LABEL, type Level } from "@/lib/levels";
import { useDeck } from "./deck-provider";

const ALERT_LEVEL: Record<string, Level> = {
  critical: "crit",
  warning: "warn",
  info: "idle",
};

export function Rail({ now }: { now: number }) {
  const deck = useDeck();
  const summary = buildDeckSummary(
    {
      host: deck.host,
      containers: deck.containers,
      agent: deck.agent,
      links: deck.links,
      storage: deck.storage,
      fresh: deck.fresh,
      failed: deck.failed,
    },
    now,
  );

  const alerts = deck.alerts;
  const alertsStale = isStale(deck.fresh.alerts, now, STALE_MS.alerts, deck.failed.alerts);
  const online = DECK_SLICES.filter(
    (slice) => deck.fresh[slice] > 0 && !deck.failed[slice],
  ).length;
  const sync = deck.lastFast ? formatStamp(new Date(deck.lastFast)) : "—";

  return (
    <aside className="deck-rail" aria-label="Estado lateral del panel">
      <BezelPanel className="rail-panel" aria-labelledby="rail-alerts">
        <div className="rail-panel__head">
          <h2 id="rail-alerts">Vigilancia</h2>
          <span className="rail-panel__num">
            {alertsStale ? "—" : String(alerts.length).padStart(2, "0")}
          </span>
        </div>
        {alerts.length === 0 ? (
          <p className="rail-panel__meta">
            {alertsStale ? "Revisando alertas…" : "Sin incidencias activas"}
          </p>
        ) : (
          <ul className="alert-list" aria-live="polite">
            {alerts.map((alert, idx) => {
              const level = ALERT_LEVEL[alert.level] ?? "idle";
              const since = Date.parse(alert.since);
              return (
                <li
                  key={alert.id ?? `${alert.title}-${idx}`}
                  className="alert-item"
                  data-level={alert.level}
                >
                  <strong>{alert.title}</strong>
                  {alert.detail ? <p>{alert.detail}</p> : null}
                  {Number.isFinite(since) ? (
                    <time dateTime={alert.since}>{formatRel(now - since)}</time>
                  ) : null}
                  <span className="sr-only">{LEVEL_LABEL[level]}</span>
                </li>
              );
            })}
          </ul>
        )}
      </BezelPanel>

      <BezelPanel className="rail-panel" aria-labelledby="rail-qr">
        <div className="rail-panel__head">
          <h2 id="rail-qr">QR rápidos</h2>
          <span className="rail-panel__meta">Escanea y abre</span>
        </div>
        <div className="qr-list">
          {QR_TARGETS.map((target) => (
            <div className="qr-card" key={target.key}>
              <span className="qr-card__plate">
                {/* Flat img: QR modules must stay pixel-perfect, no next/image. */}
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
              <span>
                <a className="qr-card__label" href={target.url} target="_blank" rel="noreferrer">
                  {target.label}
                </a>
                <span className="qr-card__url">{target.url.replace(/^https:\/\//, "")}</span>
              </span>
            </div>
          ))}
        </div>
      </BezelPanel>

      <BezelPanel className="rail-panel" aria-labelledby="rail-state">
        <div className="rail-panel__head">
          <h2 id="rail-state">Estado</h2>
          <StatusPill level={summary.overall}>{LEVEL_LABEL[summary.overall]}</StatusPill>
        </div>
        <div className="status-list">
          <div className="status-row">
            <span className="status-row__label">Lecturas activas</span>
            <span className="status-row__value num">
              {online}/{DECK_SLICES.length}
            </span>
          </div>
          <div className="status-row">
            <span className="status-row__label">Última sincronización</span>
            <span className="status-row__value num">{sync}</span>
          </div>
          <div className="status-row">
            <span className="status-row__label">Sirviendo desde</span>
            <span className="status-row__value">FastAPI</span>
          </div>
        </div>
      </BezelPanel>
    </aside>
  );
}
