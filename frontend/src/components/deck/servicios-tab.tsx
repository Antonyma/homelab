"use client";

import Link from "next/link";
import { Activity, LinkHorizontal as LinkGlyph, Network, Server } from "lucide-react";
import { LatencyBadge } from "@/components/hud";
import { StatusPill } from "@/components/hud/status-pill";
import { LEVEL_LABEL, type Level } from "@/lib/levels";
import type { LinkItem, LinksSnapshot, TailscaleSnapshot } from "@/lib/deck/types";

function linkLevel(link: LinkItem): Level {
  if (!link.ok) return "crit";
  if (link.latency_ms != null && link.latency_ms > 100) return "crit";
  if (link.latency_ms != null && link.latency_ms > 50) return "warn";
  return "ok";
}

function formatLatency(link: LinkItem): string {
  return link.latency_ms == null ? "—" : `${Math.round(link.latency_ms)} ms`;
}

export function ServiciosTab({
  links,
  tail,
}: {
  links: LinksSnapshot | null;
  tail: TailscaleSnapshot | null;
}) {
  const services = links?.items ?? [];

  return (
    <div className="space-y-6">
      <section>
        <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
          <LinkGlyph size={14} aria-hidden="true" className="text-muted-foreground" />
          ACCESOS
        </h3>
        {links ? (
          services.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {services.map((service) => (
                <Link
                  key={service.key}
                  href={service.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-4 bg-card hover:bg-accent border rounded-lg transition-colors gap-3 group"
                >
                  <LinkGlyph size={16} aria-hidden="true" className="text-muted-foreground" />
                  <span className="font-medium text-sm">{service.label}</span>
                  <LatencyBadge level={linkLevel(service)} ms={service.latency_ms} />
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No hay accesos configurados.</p>
          )
        ) : (
          <p className="text-sm text-muted-foreground">Cargando accesos...</p>
        )}
      </section>

      <section className="p-4 bg-card rounded-lg border">
        <h3 className="text-sm font-medium mb-2 flex items-center gap-2">
          <Activity size={14} aria-hidden="true" className="text-muted-foreground" />
          Latencia HTTP
        </h3>
        {links ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {services.map((service) => (
              <div key={service.key} className="flex flex-col items-center p-2 rounded bg-muted/50">
                <span className="text-muted-foreground">{service.label}</span>
                <span className="num mt-1 font-mono text-sm">{formatLatency(service)}</span>
                <span className="mt-1">
                  <LatencyBadge level={linkLevel(service)} ms={service.latency_ms} />
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Cargando latencias...</p>
        )}
      </section>

      <section className="p-4 bg-card rounded-lg border">
        <h3 className="text-sm font-medium mb-2 flex items-center gap-2">
          <Network size={14} aria-hidden="true" className="text-muted-foreground" />
          Malla · Tailscale
        </h3>
        {tail ? (
          <div className="space-y-4">
            <div className="flex justify-between items-center p-3 bg-muted/50 rounded">
              <span className="text-sm font-medium">Host</span>
              <span className="font-mono text-sm">{tail.hostname ?? "—"}</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-muted/50 rounded">
              <span className="text-sm font-medium">Estado</span>
              <StatusPill level={tail.available ? "ok" : "stale"}>
                {LEVEL_LABEL[tail.available ? "ok" : "stale"]}
              </StatusPill>
            </div>
            {tail.error ? <p className="text-xs text-muted-foreground">{tail.error}</p> : null}
            {tail.hosts.length > 0 ? (
              <ul className="space-y-2">
                {tail.hosts.map((host) => (
                  <li key={host.key} className="flex justify-between items-center p-3 bg-muted/50 rounded text-xs">
                    <span className="flex items-center gap-2">
                      <Server size={12} aria-hidden="true" className="text-muted-foreground" />
                      <span className="font-mono">{host.host}:{host.port}</span>
                    </span>
                    <span className="text-muted-foreground">
                      {host.handlers.length} handlers · {host.funnel ? "Funnel" : "tailnet"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">Sin handlers publicados.</p>
            )}
            {tail.peers.length > 0 ? (
              <ul className="space-y-2">
                {tail.peers.map((peer) => (
                  <li key={peer.name} className="flex justify-between items-center p-3 bg-muted/50 rounded text-xs">
                    <span className="flex items-center gap-2">
                      <Server size={12} aria-hidden="true" className="text-muted-foreground" />
                      {peer.name}
                    </span>
                    <span className="text-muted-foreground">{peer.online ? "en línea" : "sin conexión"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">Sin nodos conectados.</p>
            )}
            <div className="flex justify-between items-center p-3 bg-muted/50 rounded">
              <span className="text-sm font-medium">Funnel</span>
              <span className="font-mono text-xs">
                {tail.funnel_hosts.length > 0 ? tail.funnel_hosts.join(", ") : "—"}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Cargando malla...</p>
        )}
      </section>
    </div>
  );
}
