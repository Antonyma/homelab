import { describe, expect, it } from "vitest";
import {
  applyAlerts,
  applyFastFeed,
  applySlowFeed,
  initialFeed,
  markFailed,
} from "./feed";
import type { AgentSnapshot, ContainersSnapshot, HostSnapshot, LinksSnapshot } from "./types";

const NOW = 10_000_000;

const host = { hostname: "pi" } as HostSnapshot;
const containers = { available: true, items: [] } as ContainersSnapshot;
const agent = { online: true, age_seconds: 1, last: null } as AgentSnapshot;
const links = { down: 0, items: [] } as LinksSnapshot;

describe("deck feed", () => {
  it("starts empty with no freshness or failures", () => {
    const feed = initialFeed();
    expect(feed.host).toBeNull();
    expect(feed.alerts).toEqual([]);
    expect(feed.lastFast).toBe(0);
    expect(feed.lastFastOk).toBeNull();
    expect(Object.values(feed.fresh)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(Object.values(feed.failed)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it("merges fast results and records a successful attempt", () => {
    const feed = applyFastFeed(initialFeed(), { host, containers, agent }, NOW);
    expect(feed.host).toBe(host);
    expect(feed.containers).toBe(containers);
    expect(feed.agent).toBe(agent);
    expect(feed.fresh.host).toBe(NOW);
    expect(feed.fresh.containers).toBe(NOW);
    expect(feed.fresh.agent).toBe(NOW);
    expect(feed.lastFast).toBe(NOW);
    expect(feed.lastFastOk).toBe(true);
  });

  it("records a failed fast attempt without dropping previous data", () => {
    const seeded = applyFastFeed(initialFeed(), { host }, NOW);
    const failed = applyFastFeed(seeded, {}, NOW + 2000);
    expect(failed.host).toBe(host);
    expect(failed.fresh.host).toBe(NOW);
    expect(failed.lastFast).toBe(NOW + 2000);
    expect(failed.lastFastOk).toBe(false);
  });

  it("merges slow results and alerts", () => {
    const slow = applySlowFeed(initialFeed(), { links }, NOW);
    expect(slow.links).toBe(links);
    expect(slow.fresh.links).toBe(NOW);
    expect(slow.lastSlow).toBe(NOW);

    const alerted = applyAlerts(slow, [{ id: "x", level: "warning", title: "x", detail: "", since: "" }], NOW);
    expect(alerted.alerts).toHaveLength(1);
    expect(alerted.fresh.alerts).toBe(NOW);
    expect(alerted.failed.alerts).toBe(false);
  });

  it("clears the failure flag of the slice that succeeds", () => {
    const failed = markFailed(initialFeed(), "host");
    expect(failed.failed.host).toBe(true);

    const recovered = applyFastFeed(failed, { host }, NOW);
    expect(recovered.failed.host).toBe(false);
  });
});
