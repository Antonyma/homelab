import type {
  AgentSnapshot,
  AlertItem,
  ContainersSnapshot,
  DeckSlice,
  HostSnapshot,
  LinksSnapshot,
  StorageSnapshot,
  TailscaleSnapshot,
} from "./types";

export const DECK_SLICES: readonly DeckSlice[] = [
  "host",
  "containers",
  "agent",
  "links",
  "tail",
  "storage",
  "alerts",
];

export type DeckFeed = {
  host: HostSnapshot | null;
  containers: ContainersSnapshot | null;
  agent: AgentSnapshot | null;
  links: LinksSnapshot | null;
  tail: TailscaleSnapshot | null;
  storage: StorageSnapshot | null;
  alerts: AlertItem[];
  fresh: Record<DeckSlice, number>;
  failed: Record<DeckSlice, boolean>;
  lastFast: number;
  lastFastOk: boolean | null;
  lastSlow: number;
};

export type FastResult = {
  host?: HostSnapshot;
  containers?: ContainersSnapshot;
  agent?: AgentSnapshot;
};

export type SlowResult = {
  links?: LinksSnapshot;
  tail?: TailscaleSnapshot;
  storage?: StorageSnapshot;
};

const freshRecord = (): Record<DeckSlice, number> => ({
  host: 0,
  containers: 0,
  agent: 0,
  links: 0,
  tail: 0,
  storage: 0,
  alerts: 0,
});

const failedRecord = (): Record<DeckSlice, boolean> => ({
  host: false,
  containers: false,
  agent: false,
  links: false,
  tail: false,
  storage: false,
  alerts: false,
});

export function initialFeed(): DeckFeed {
  return {
    host: null,
    containers: null,
    agent: null,
    links: null,
    tail: null,
    storage: null,
    alerts: [],
    fresh: freshRecord(),
    failed: failedRecord(),
    lastFast: 0,
    lastFastOk: null,
    lastSlow: 0,
  };
}

export function applyFastFeed(feed: DeckFeed, result: FastResult, now: number): DeckFeed {
  const keys = Object.keys(result) as Array<keyof FastResult>;
  const fresh = { ...feed.fresh };
  const failed = { ...feed.failed };
  for (const key of keys) {
    fresh[key] = now;
    failed[key] = false;
  }
  return {
    ...feed,
    ...result,
    fresh,
    failed,
    lastFast: now,
    lastFastOk: keys.length > 0,
  };
}

export function applySlowFeed(feed: DeckFeed, result: SlowResult, now: number): DeckFeed {
  const keys = Object.keys(result) as Array<keyof SlowResult>;
  const fresh = { ...feed.fresh };
  const failed = { ...feed.failed };
  for (const key of keys) {
    fresh[key] = now;
    failed[key] = false;
  }
  return { ...feed, ...result, fresh, failed, lastSlow: now };
}

export function applyAlerts(feed: DeckFeed, alerts: AlertItem[], now: number): DeckFeed {
  return {
    ...feed,
    alerts,
    fresh: { ...feed.fresh, alerts: now },
    failed: { ...feed.failed, alerts: false },
  };
}

export function markFailed(feed: DeckFeed, slice: DeckSlice): DeckFeed {
  return { ...feed, failed: { ...feed.failed, [slice]: true } };
}
