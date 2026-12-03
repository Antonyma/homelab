"use client";

import { KeyValues } from "@/components/hud/key-values";
import { Notice } from "@/components/hud/notice";
import { Readout } from "@/components/hud/readout";
import { SectionHead } from "@/components/hud/section-head";
import { Sparkline } from "@/components/hud/sparkline";
import { StatusLamp } from "@/components/hud/status-lamp";
import { StatusPill } from "@/components/hud/status-pill";
import { formatGb, formatMbps, formatMemory, formatNumber, formatRel, formatTemp, formatUptime } from "@/lib/deck/format";
import { seriesValues } from "@/lib/deck/history";
import type { DeckSummary, StatusEntry } from "@/lib/deck/status";
import { LEVEL_LABEL, levelTemp, type Level } from "@/lib/levels";
import { useFeed } from "@/state";
import type { DeckTab } from "../deck-tabs";

const PERCENT_DOMAIN = [0, 100] as const;

type Tile = { key: keyof Omit<DeckSummary, "overall">; label: string; tab: DeckTab };

const TILES: Tile[] = [
  { key: "host", label: "Núcleo", tab: "resumen" },
  { key: "docker", label: "Contenedores", tab: "docker" },
  { key: "services", label: "Accesos", tab: "servicios" },
  { key: "backups", label: "Última copia", tab: "sistema" },
  { key: "tower", label: "Torre", tab: "resumen" },
];

function StatusTile({ label, entry, onClick }: { label: string; entry: StatusEntry; onClick?: () => void }) {
  const body = (
    <>
      <span className="tile__head">
        <StatusLamp level={entry.level} label={LEVEL_LABEL[entry.level]} />
        <span className="tile__label">{label}</span>
      </span>
      <span className="tile__value num" data-level={entry.level}>
        {entry.value}
      </span>
      <span className="tile__meta">{entry.meta}</span>
    </>
  );
  return onClick ? (
    <button type="button" className="tile" data-level={entry.level} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="tile" data-level={entry.level}>
      {body}
    </div>
  );
}

function CoreInstrument() {
  const { host, storage, history } = useFeed();
  const hddMount = storage?.hdd?.mounted ? storage.hdd.mount : null;
  const hddFree = hddMount ? storage?.filesystems.find((fs) => fs.mount === hddMount)?.free_gb : null;
  const cpu = seriesValues(history.host, "cpu");
  const ram = seriesValues(history.host, "ram");

  return (
    <section className="instrument" aria-labelledby="core-heading">
      <SectionHead
        id="core-heading"
        title="NÚCLEO · RASPBERRY PI"
        aside={<span className="instrument__meta num">{host?.os?.trim() || "—"}</span>}
      />
      <div className="readout-grid" data-cols="2">
        <Readout label="CPU" value={host?.cpu_percent} warnAt={75} critAt={90} />
        <Readout label="RAM" value={host?.ram_percent} warnAt={80} critAt={92} />
        <Readout
          label="TEMP CPU"
          value={host?.temp_c}
          display={formatTemp(host?.temp_c)}
          level={levelTemp(host?.temp_c)}
        />
        <Readout label="DISCO SD" value={host?.disk_percent} warnAt={80} critAt={92} />
      </div>
      <KeyValues
        items={[
          { label: "RAM USADA", value: formatMemory(host?.ram_used_gb, host?.ram_total_gb) },
          { label: "UPTIME", value: host ? formatUptime(host.uptime_seconds) : "—" },
          { label: "RED", value: formatMbps(host?.net_recv_mbps, host?.net_sent_mbps) },
          { label: "HDD USB", value: hddFree == null ? "—" : `${formatGb(hddFree)} libres` },
        ]}
      />
      <div className="instrument__chart">
        <span className="hud-label">CPU · RAM · últimos 2 min</span>
        {cpu.length + ram.length > 0 ? (
          <Sparkline data={cpu} secondary={ram} height={64} label="CPU" secondaryLabel="RAM" domain={PERCENT_DOMAIN} />
        ) : (
          <Notice tone="empty">Recopilando historial…</Notice>
        )}
      </div>
    </section>
  );
}

function TowerInstrument() {
  const { agent } = useFeed();
  const sample = agent?.last ?? null;
  const online = Boolean(agent?.online && sample);
  const age = agent?.age_seconds;
  // Desconectada: se conservan las últimas cifras pero en gris, nunca como lectura viva.
  const forced: Level | undefined = online ? undefined : "stale";

  const pill = online ? (
    <StatusPill level="ok">En línea · {age != null ? `${formatNumber(age, 1)} s` : "—"}</StatusPill>
  ) : (
    <StatusPill level="stale">Sin conexión</StatusPill>
  );

  return (
    <section className="instrument" aria-labelledby="tower-heading" data-offline={online ? undefined : "true"}>
      <SectionHead id="tower-heading" title="TORRE ANTONIO" aside={pill} />
      {!sample && !online ? (
        <Notice tone="empty" title="Sin telemetría">
          El agente de Windows aún no ha enviado muestras a /api/agent.
        </Notice>
      ) : null}
      <div className="readout-grid" data-cols="3">
        <Readout label="CPU" value={sample?.cpu_percent} level={forced} warnAt={75} critAt={90} />
        <Readout label="RAM" value={sample?.ram_percent} level={forced} warnAt={80} critAt={92} />
        <Readout label="GPU" value={sample?.gpu_percent} level={forced} warnAt={85} critAt={95} />
        <Readout label="DISCO" value={sample?.disk_percent} level={forced} warnAt={85} critAt={95} />
        <Readout
          label="TEMP CPU"
          value={sample?.cpu_temp_c}
          display={formatTemp(sample?.cpu_temp_c)}
          level={forced ?? levelTemp(sample?.cpu_temp_c)}
        />
        <Readout
          label="TEMP GPU"
          value={sample?.gpu_temp_c}
          display={formatTemp(sample?.gpu_temp_c)}
          level={forced ?? levelTemp(sample?.gpu_temp_c)}
        />
      </div>
      <KeyValues
        items={[
          { label: "RAM USADA", value: formatMemory(sample?.ram_used_gb, sample?.ram_total_gb) },
          { label: "RED", value: formatMbps(sample?.net_recv_mbps, sample?.net_sent_mbps) },
          {
            label: "ÚLTIMA MUESTRA",
            value: age != null ? formatRel(age * 1000) : "—",
            level: online ? undefined : "stale",
          },
        ]}
      />
    </section>
  );
}

export function SummaryTab({
  summary,
  onNavigate,
}: {
  summary: DeckSummary;
  onNavigate?: (tab: DeckTab) => void;
}) {
  return (
    <div className="tab-body">
      <section aria-label="Estado general">
        <div className="tile-grid">
          {TILES.map((tile) => (
            <StatusTile
              key={tile.key}
              label={tile.label}
              entry={summary[tile.key]}
              onClick={onNavigate && tile.tab !== "resumen" ? () => onNavigate(tile.tab) : undefined}
            />
          ))}
        </div>
      </section>
      <div className="instrument-grid">
        <CoreInstrument />
        <TowerInstrument />
      </div>
    </div>
  );
}
