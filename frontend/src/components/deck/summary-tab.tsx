"use client";

import { Meter } from "@/components/hud/meter";
import { Sparkline } from "@/components/hud/sparkline";
import { StatusPill } from "@/components/hud/status-pill";
import { Readout } from "@/components/hud/readout";
import { formatNumber, formatPercent, formatTemp, formatUptime } from "@/lib/deck/format";
import { levelTemp, type Level } from "@/lib/levels";
import { useDeck } from "./deck-provider";

function formatMemory(
  used: number | null | undefined,
  total: number | null | undefined,
): string {
  if (used == null || total == null) return "—";
  return `${formatNumber(used, 1)} / ${formatNumber(total, 1)} GB`;
}

function formatNetwork(
  received: number | null | undefined,
  sent: number | null | undefined,
): string {
  if (received == null || sent == null) return "—";
  return `↓${formatNumber(received, 2)} ↑${formatNumber(sent, 2)} Mbps`;
}

function finitePoints(values: Array<number | null>): number[] {
  return values.filter(
    (value): value is number => value != null && Number.isFinite(value),
  );
}

export function SummaryTab() {
  const deck = useDeck();
  const host = deck.host;
  const agent = deck.agent;
  const sample = agent?.last ?? null;

  const towerOnline = Boolean(agent?.online && sample?.cpu_percent != null);
  const towerLevel: Level = towerOnline ? "ok" : "stale";
  const age = agent?.age_seconds;
  const towerLabel = towerOnline
    ? `EN LÍNEA · ${age != null && Number.isFinite(age) ? `${age.toFixed(1)}s` : "—"}`
    : "SIN CONEXIÓN";

  const hddMount = deck.storage?.hdd?.mounted ? deck.storage.hdd.mount : null;
  const hddFree = hddMount
    ? deck.storage?.filesystems.find((filesystem) => filesystem.mount === hddMount)?.free_gb
    : null;

  const cpuHistory = finitePoints(deck.history.host.map((entry) => entry.cpu));
  const ramHistory = finitePoints(deck.history.host.map((entry) => entry.ram));

  return (
    <div className="summary-panel">
      {/* NÚCLEO · RASPBERRY PI */}
      <section className="readouts">
        <header className="summary__head">
          <h2>NÚCLEO · RASPBERRY PI</h2>
          <span className="summary-block__meta num">{host?.os?.trim() || "—"}</span>
        </header>

        <div className="readouts">
          <Readout label="CPU" value={host?.cpu_percent ?? 0} unit="%"/>
          <Readout label="RAM" value={host?.ram_percent ?? 0} unit="%"/>
          <Readout label="TEMP CPU" value={host?.temp_c ?? 0} unit="°C"/>
          <Readout label="DISCO SD" value={host?.disk_percent ?? 0} unit="%"/>
        </div>

        {/* Info rows */}
        <div className="stat-group">
          <div className="info-row">
            <span className="info-row__label">RAM</span>
            <span className="info-row__value">{formatMemory(host?.ram_used_gb, host?.ram_total_gb)}</span>
          </div>
          <div className="info-row">
            <span className="info-row__label">UPTIME</span>
            <span className="info-row__value">{host?.uptime_seconds != null ? formatUptime(host.uptime_seconds) : "—"}</span>
          </div>
          <div className="info-row">
            <span className="info-row__label">RED</span>
            <span className="info-row__value">{formatNetwork(host?.net_recv_mbps, host?.net_sent_mbps)}</span>
          </div>
          <div className="info-row">
            <span className="info-row__label">HDD USB</span>
            <span className="info-row__value">{hddFree == null ? "—" : `${formatNumber(hddFree)} GB libres`}</span>
          </div>
        </div>

        {/* Sparkline */}
        <div className="sparkline-container">
          <Sparkline data={cpuHistory} secondary={ramHistory} height={72} label="CPU" secondaryLabel="RAM"/>
        </div>
      </section>

      {/* TORRE ANTONIO */}
      <section className="readouts">
        <header className="summary__head">
          <h2>TORRE ANTONIO</h2>
          <StatusPill level={towerLevel}>{towerLabel}</StatusPill>
        </header>

        <div className="readouts">
          <Readout label="CPU" value={sample?.cpu_percent ?? 0} unit="%"/>
          <Readout label="RAM" value={sample?.ram_percent ?? 0} unit="%"/>
          <Readout label="GPU" value={sample?.gpu_percent ?? 0} unit="%"/>
          <Readout label="DISCO" value={sample?.disk_percent ?? 0} unit="%"/>
        </div>

        {/* Info rows */}
        <div className="stat-group">
          <div className="info-row">
            <span className="info-row__label">TEMP CPU</span>
            <span className="info-row__value">{formatTemp(sample?.cpu_temp_c)}{sample?.cpu_temp_c != null ? ` (${levelTemp(sample.cpu_temp_c)})` : ""}</span>
          </div>
          <div className="info-row">
            <span className="info-row__label">TEMP GPU</span>
            <span className="info-row__value">{formatTemp(sample?.gpu_temp_c)}{sample?.gpu_temp_c != null ? ` (${levelTemp(sample.gpu_temp_c)})` : ""}</span>
          </div>
          <div className="info-row">
            <span className="info-row__label">RAM USADA</span>
            <span className="info-row__value">{formatMemory(sample?.ram_used_gb, sample?.ram_total_gb)}</span>
          </div>
          <div className="info-row">
            <span className="info-row__label">RED</span>
            <span className="info-row__value">{formatNetwork(sample?.net_recv_mbps, sample?.net_sent_mbps)}</span>
          </div>
        </div>
      </section>

      <p className="hud-label summary__foot">
        Datos en tiempo real del Núcleo Raspberry Pi y Torre Antonio.
      </p>
    </div>
  );
}
