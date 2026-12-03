"use client";

import { ExternalLink } from "lucide-react";
import { Notice } from "@/components/hud/notice";
import { SectionHead } from "@/components/hud/section-head";
import { StatusLamp } from "@/components/hud/status-lamp";
import { StatusPill } from "@/components/hud/status-pill";
import { linkLevel } from "@/lib/deck/status";
import type { LinkItem, TailscaleSnapshot } from "@/lib/deck/types";
import { useFeed } from "@/state";

function linkReading(link: LinkItem): string {
  if (!link.ok) return typeof link.status === "number" ? `HTTP ${link.status}` : String(link.status);
  return link.latency_ms == null ? "OK" : `${Math.round(link.latency_ms)} ms`;
}

function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

function AccessGrid() {
  const { links, failed } = useFeed();

  if (!links) {
    return failed.links ? (
      <Notice tone="error" title="Sin datos de accesos">
        /api/links no respondió.
      </Notice>
    ) : (
      <Notice tone="loading" rows={3} title="Sondeando accesos…" />
    );
  }
  if (links.items.length === 0) {
    return (
      <Notice tone="empty" title="Sin accesos">
        Añade entradas en <code>backend/data/catalog.json</code>.
      </Notice>
    );
  }

  return (
    <ul className="service-grid">
      {links.items.map((link) => {
        const level = linkLevel(link);
        return (
          <li key={link.key}>
            <a className="service-card" data-level={level} href={link.url} target="_blank" rel="noopener noreferrer">
              <span className="service-card__icon" aria-hidden="true">
                {link.icon}
              </span>
              <span className="service-card__names">
                <span className="service-card__label">
                  {link.label}
                  <ExternalLink aria-hidden="true" className="service-card__ext" />
                </span>
                <span className="service-card__url num">{displayUrl(link.url)}</span>
              </span>
              <StatusPill level={level} className="service-card__pill">
                {linkReading(link)}
              </StatusPill>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function TailscalePanel({ tail }: { tail: TailscaleSnapshot }) {
  if (!tail.available) {
    return (
      <Notice tone="error" title="Tailscale sin datos">
        {tail.error || "La CLI de Tailscale no responde."}
      </Notice>
    );
  }
  const online = tail.peers.filter((peer) => peer.online).length;

  return (
    <div className="mesh">
      <div className="mesh__block">
        <span className="hud-label">Publicaciones · tailscale serve</span>
        {tail.hosts.length === 0 ? (
          <Notice tone="empty">Sin handlers publicados.</Notice>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Puerto</th>
                  <th scope="col">Exposición</th>
                  <th scope="col">Rutas</th>
                </tr>
              </thead>
              <tbody>
                {tail.hosts.map((host) => (
                  <tr key={host.key}>
                    <td className="num">:{host.port}</td>
                    <td>
                      <StatusPill level={host.funnel ? "warn" : "ok"}>{host.funnel ? "Funnel público" : "Tailnet"}</StatusPill>
                    </td>
                    <td>
                      <ul className="handler-list">
                        {host.handlers.map((handler) => (
                          <li key={handler.path}>
                            <span className="num">{handler.path}</span>
                            <span aria-hidden="true"> → </span>
                            <span className="handler-list__target num">{handler.target || "—"}</span>
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mesh__block">
        <span className="hud-label">
          Nodos · {online}/{tail.peers.length} en línea
        </span>
        {tail.peers.length === 0 ? (
          <Notice tone="empty">No hay otros nodos en la tailnet.</Notice>
        ) : (
          <ul className="peer-list">
            {tail.peers.map((peer) => (
              <li key={peer.name} className="peer" data-online={peer.online ? "true" : "false"}>
                <StatusLamp level={peer.online ? "ok" : "idle"} label={peer.online ? "en línea" : "sin conexión"} />
                <span className="peer__name">{peer.name}</span>
                <span className="peer__os">{peer.os || "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function ServicesTab() {
  const { links, tail, failed } = useFeed();
  const down = links?.down ?? 0;
  const total = links?.items.length ?? 0;

  return (
    <div className="tab-body">
      <section aria-labelledby="access-heading">
        <SectionHead
          id="access-heading"
          title="ACCESOS"
          aside={
            links ? (
              <StatusPill level={down ? "warn" : "ok"}>
                {total - down}/{total} responden
              </StatusPill>
            ) : null
          }
        />
        <AccessGrid />
      </section>

      <section aria-labelledby="mesh-heading">
        <SectionHead
          id="mesh-heading"
          title="MALLA · TAILSCALE"
          aside={tail?.hostname ? <span className="instrument__meta num">{tail.hostname}</span> : null}
        />
        {tail ? (
          <TailscalePanel tail={tail} />
        ) : failed.tail ? (
          <Notice tone="error" title="Sin datos de Tailscale">
            /api/tailscale no respondió.
          </Notice>
        ) : (
          <Notice tone="loading" rows={3} title="Consultando Tailscale…" />
        )}
      </section>
    </div>
  );
}
