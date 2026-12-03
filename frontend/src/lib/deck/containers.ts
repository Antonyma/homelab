import { CONTAINER_META } from "./config";
import type { ContainerItem } from "./types";

export type ContainerFilter = "visible" | "all" | "off";
export type ContainerSortKey = "state" | "name" | "cpu" | "mem";
export type ContainerSort = { key: ContainerSortKey; dir: "asc" | "desc" };

export function containerLabel(name: string): string {
  return CONTAINER_META[name]?.label ?? name;
}

function compareValue(item: ContainerItem, key: ContainerSortKey): number | string {
  if (key === "state") return item.running ? 0 : 1;
  if (key === "name") return containerLabel(item.name).toLowerCase();
  return Number(item[`${key}_percent`] ?? -1);
}

export function queryContainers(
  items: ContainerItem[],
  options: {
    query: string;
    filter: ContainerFilter;
    hidden: ReadonlySet<string>;
    sort: ContainerSort;
  },
): ContainerItem[] {
  const query = options.query.toLowerCase().trim();
  const filtered = items.filter((item) => {
    const label = containerLabel(item.name);
    if (query && !`${item.name} ${label} ${item.image}`.toLowerCase().includes(query)) {
      return false;
    }
    if (options.filter === "visible") return !options.hidden.has(item.name);
    if (options.filter === "off") return !item.running;
    return true;
  });

  const direction = options.sort.dir === "asc" ? 1 : -1;
  return [...filtered].sort((a, b) => {
    const left = compareValue(a, options.sort.key);
    const right = compareValue(b, options.sort.key);
    if (left < right) return -1 * direction;
    if (left > right) return 1 * direction;
    return containerLabel(a.name).localeCompare(containerLabel(b.name), "es");
  });
}

export function toggleContainerSort(
  current: ContainerSort,
  key: ContainerSortKey,
): ContainerSort {
  if (current.key === key) {
    return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  }
  return { key, dir: key === "name" ? "asc" : "desc" };
}

export function containerCounts(items: ContainerItem[]): {
  total: number;
  running: number;
  stopped: number;
} {
  const running = items.filter((item) => item.running).length;
  return { total: items.length, running, stopped: items.length - running };
}
