import { describe, expect, it } from "vitest";
import {
  containerCounts,
  containerLabel,
  queryContainers,
  toggleContainerSort,
  type ContainerSort,
} from "./containers";
import type { Catalog, ContainerItem } from "./types";

const catalog: Catalog = {
  containers: {
    facturacion_app_v2: { label: "Facturación", icon: "€", url: null, hidden: false },
  },
  qr: [],
};

const items: ContainerItem[] = [
  {
    name: "facturacion_app_v2",
    short_id: "aaa",
    image: "ghcr.io/acme/facturacion:2",
    state: "running",
    running: true,
    cpu_percent: 24,
    mem_percent: 40,
  },
  {
    name: "uptime-kuma",
    short_id: "bbb",
    image: "louislam/uptime-kuma:1",
    state: "running",
    running: true,
    cpu_percent: 4,
    mem_percent: 12,
  },
  {
    name: "vaultwarden",
    short_id: "ccc",
    image: "vaultwarden/server:latest",
    state: "exited",
    running: false,
    cpu_percent: null,
    mem_percent: null,
  },
];

const sort: ContainerSort = { key: "state", dir: "asc" };

describe("container queries", () => {
  it("uses the configured label with a technical-name fallback", () => {
    expect(containerLabel("facturacion_app_v2", catalog)).toBe("Facturación");
    expect(containerLabel("facturacion_app_v2", null)).toBe("facturacion_app_v2");
    expect(containerLabel("unknown", catalog)).toBe("unknown");
  });

  it("searches technical names, accented labels and images", () => {
    expect(
      queryContainers(items, { query: "Facturación", filter: "all", hidden: new Set(), sort, catalog }),
    ).toHaveLength(1);
    expect(
      queryContainers(items, { query: "kuma", filter: "all", hidden: new Set(), sort }),
    ).toHaveLength(1);
    expect(
      queryContainers(items, {
        query: "vaultwarden/server",
        filter: "all",
        hidden: new Set(),
        sort,
      }),
    ).toHaveLength(1);
  });

  it("applies the visible, all and stopped filters", () => {
    const hidden = new Set(["vaultwarden"]);
    expect(
      queryContainers(items, { query: "", filter: "visible", hidden, sort }).map((item) => item.name),
    ).toEqual(["facturacion_app_v2", "uptime-kuma"]);
    expect(
      queryContainers(items, { query: "", filter: "all", hidden, sort }).map((item) => item.name),
    ).toHaveLength(3);
    expect(
      queryContainers(items, { query: "", filter: "off", hidden, sort }).map((item) => item.name),
    ).toEqual(["vaultwarden"]);
    expect(
      queryContainers(items, { query: "", filter: "hidden", hidden, sort }).map((item) => item.name),
    ).toEqual(["vaultwarden"]);
  });

  it("sorts missing metrics last when ordering by CPU descending", () => {
    const cpuSort: ContainerSort = { key: "cpu", dir: "desc" };
    expect(
      queryContainers(items, { query: "", filter: "all", hidden: new Set(), sort: cpuSort }).map(
        (item) => item.name,
      ),
    ).toEqual(["facturacion_app_v2", "uptime-kuma", "vaultwarden"]);
  });

  it("toggles direction on the same key and defaults new keys by type", () => {
    expect(toggleContainerSort({ key: "state", dir: "asc" }, "state")).toEqual({
      key: "state",
      dir: "desc",
    });
    expect(toggleContainerSort({ key: "state", dir: "asc" }, "name")).toEqual({
      key: "name",
      dir: "asc",
    });
    expect(toggleContainerSort({ key: "state", dir: "asc" }, "cpu")).toEqual({
      key: "cpu",
      dir: "desc",
    });
  });

  it("counts total, running and stopped containers", () => {
    expect(containerCounts(items)).toEqual({ total: 3, running: 2, stopped: 1 });
  });
});
