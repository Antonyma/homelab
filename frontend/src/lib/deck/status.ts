import type { Level } from "@/lib/levels";
import { levelPct, levelTemp } from "@/lib/levels";
import { STALE_MS } from "./config";
import { formatAgeHours, formatNumber, formatPercent, formatRel } from "./format";
import type {
  AgentSnapshot,
  ContainersSnapshot,
  DeckSlice,
  HostSnapshot,
  LinksSnapshot,
  StorageSnapshot,
} from "./types";

export type DeckStatusInput = {
  host: HostSnapshot | null;
  containers: ContainersSnapshot | null;
  agent: AgentSnapshot | null;
  links: LinksSnapshot | null;
  storage: StorageSnapshot | null;
  fresh: Record<DeckSlice, number>;
  failed: Record<DeckSlice, boolean>;
};

export type StatusEntry = { level: Level; value: string; meta: string };

export type DeckSummary = {
  host: StatusEntry;
  docker: StatusEntry;
  services: StatusEntry;
  backups: StatusEntry;
  tower: StatusEntry;
  overall: Level;
};

const IDLE: StatusEntry = { level: "idle", value: "—", meta: "sin datos" };

const RANK: Record<Level, number> = { idle: 0, ok: 1, stale: 2, warn: 3, crit: 4 };

const worst = (levels: Level[]): Level =>
  levels.reduce<Level>((result, level) => (RANK[level] > RANK[result] ? level : result), "idle");

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

export function isStale(
  freshAt: number,
  now: number,
  limit: number,
  failed = false,
): boolean {
  if (failed) return true;
  return Boolean(freshAt) && now - freshAt > limit;
}

export function linkStatus(input: { lastFast: number; lastFastOk: boolean | null }): {
  level: Level;
  label: string;
} {
  if (!input.lastFast) return { level: "idle", label: "Conectando" };
  if (input.lastFastOk) return { level: "ok", label: "Enlace activo" };
  return { level: "crit", label: "Sin enlace" };
}

function hostEntry(input: DeckStatusInput, now: number): StatusEntry {
  const host = input.host;
  if (!host) return IDLE;

  const level = worst([
    levelPct(host.cpu_percent, 75, 90),
    levelPct(host.ram_percent, 80, 92),
    levelTemp(host.temp_c),
  ]);
  const stale = isStale(input.fresh.host, now, STALE_MS.fast, input.failed.host);
  return {
    level: stale ? "stale" : level,
    value: host.temp_c == null ? formatPercent(host.cpu_percent) : `${formatNumber(host.temp_c)} °C`,
    meta:
      host.temp_c == null
        ? `RAM ${formatPercent(host.ram_percent)} · sin sensor de temperatura`
        : `CPU ${formatPercent(host.cpu_percent)} · RAM ${formatPercent(host.ram_percent)}`,
  };
}

function dockerEntry(input: DeckStatusInput, now: number): StatusEntry {
  const containers = input.containers;
  if (!containers) return IDLE;
  if (!containers.available) {
    return { level: "crit", value: "sin datos", meta: "Docker no responde" };
  }

  const items = containers.items ?? [];
  const running = items.filter((item) => item.running).length;
  const stopped = items.length - running;
  const stale = isStale(input.fresh.containers, now, STALE_MS.fast, input.failed.containers);
  return {
    level: stale ? "stale" : stopped ? "warn" : "ok",
    value: `${running}/${items.length}`,
    meta: stopped ? plural(stopped, "detenido", "detenidos") : "todos en marcha",
  };
}

function servicesEntry(input: DeckStatusInput, now: number): StatusEntry {
  const links = input.links;
  if (!links) return IDLE;

  const items = links.items ?? [];
  const down = links.down ?? items.filter((item) => !item.ok).length;
  const stale = isStale(input.fresh.links, now, STALE_MS.slow, input.failed.links);
  return {
    level: stale ? "stale" : down ? "warn" : "ok",
    value: `${items.length - down}/${items.length}`,
    meta: down ? `${down} sin respuesta` : "todos responden",
  };
}

function backupsEntry(input: DeckStatusInput, now: number): StatusEntry {
  const storage = input.storage;
  if (!storage) return IDLE;

  const backups = storage.backups;
  const stale = isStale(input.fresh.storage, now, STALE_MS.slow, input.failed.storage);
  if (!backups.available) {
    return {
      level: stale ? "stale" : "crit",
      value: "sin datos",
      meta: "no se puede leer el destino",
    };
  }

  const hours = backups.latest?.age_hours ?? null;
  const level: Level = hours == null || hours > 48 ? "crit" : hours > 26 ? "warn" : "ok";
  return {
    level: stale ? "stale" : level,
    value: formatAgeHours(hours),
    meta:
      backups.size_mb == null
        ? "copias"
        : `${formatNumber(backups.size_mb / 1024, 1)} GB · ${backups.destination || "destino"}`,
  };
}

function towerEntry(input: DeckStatusInput, now: number): StatusEntry {
  const agent = input.agent;
  if (!agent) return IDLE;

  const sample = agent.last;
  const online = Boolean(agent.online && sample?.cpu_percent != null);
  const stale = isStale(input.fresh.agent, now, STALE_MS.fast, input.failed.agent);

  if (online && sample) {
    return {
      level: stale ? "stale" : "ok",
      value: formatPercent(sample.cpu_percent),
      meta: `RAM ${formatPercent(sample.ram_percent)} · disco ${formatPercent(sample.disk_percent)}`,
    };
  }

  return {
    level: stale ? "stale" : "warn",
    value: "sin datos",
    meta: sample
      ? `última muestra ${formatRel((agent.age_seconds || 0) * 1000)}`
      : "sin telemetría",
  };
}

export function buildDeckSummary(input: DeckStatusInput, now: number): DeckSummary {
  const summary: DeckSummary = {
    host: hostEntry(input, now),
    docker: dockerEntry(input, now),
    services: servicesEntry(input, now),
    backups: backupsEntry(input, now),
    tower: towerEntry(input, now),
    overall: "idle",
  };
  summary.overall = worst([
    summary.host.level,
    summary.docker.level,
    summary.services.level,
    summary.backups.level,
    summary.tower.level,
  ]);
  return summary;
}
