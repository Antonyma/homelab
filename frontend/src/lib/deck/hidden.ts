import { HIDDEN_STORAGE_KEYS } from "./config";
import type { Catalog } from "./types";

type ReadableStorage = { getItem(key: string): string | null };
type WritableStorage = { setItem(key: string, value: string): void };

/** Contenedores ocultos por defecto según el catálogo (`hidden: true`). */
export function defaultHidden(catalog: Catalog | null): Set<string> {
  return new Set(
    Object.entries(catalog?.containers ?? {})
      .filter(([, meta]) => meta.hidden)
      .map(([name]) => name),
  );
}

/**
 * Preferencia del usuario si existe (clave actual y luego la heredada);
 * `null` si nunca se ha guardado, para que mande el catálogo.
 */
export function readHiddenContainers(storage: ReadableStorage | null): Set<string> | null {
  if (!storage) return null;
  try {
    for (const key of HIDDEN_STORAGE_KEYS) {
      const stored = storage.getItem(key);
      if (stored != null) {
        const parsed: unknown = JSON.parse(stored);
        return new Set(
          Array.isArray(parsed) ? parsed.filter((name): name is string => typeof name === "string") : [],
        );
      }
    }
  } catch {
    return new Set();
  }
  return null;
}

export function writeHiddenContainers(storage: WritableStorage | null, hidden: ReadonlySet<string>): void {
  try {
    storage?.setItem(HIDDEN_STORAGE_KEYS[0], JSON.stringify([...hidden].sort()));
  } catch {
    // Almacenamiento lleno o bloqueado: la preferencia vive solo en memoria.
  }
}
