import { CONTAINER_META, HIDDEN_STORAGE_KEYS } from "./config";

type ReadableStorage = { getItem(key: string): string | null };

export function readHiddenContainers(storage: ReadableStorage | null): Set<string> {
  if (!storage) {
    return new Set(defaultHidden());
  }

  try {
    for (const key of HIDDEN_STORAGE_KEYS) {
      const stored = storage.getItem(key);
      if (stored != null) {
        const parsed: unknown = JSON.parse(stored);
        return new Set(Array.isArray(parsed) ? parsed.filter((name) => typeof name === "string") : []);
      }
    }
  } catch {
    return new Set();
  }

  return new Set(defaultHidden());
}

function defaultHidden(): string[] {
  return Object.entries(CONTAINER_META)
    .filter(([, meta]) => meta.defaultVisible === false)
    .map(([name]) => name);
}
