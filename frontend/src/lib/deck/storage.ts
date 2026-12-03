import { TOKEN_STORAGE_KEYS } from "./config";

export type TokenStorage = {
  getItem: (key: string) => string | null;
  setItem?: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
};

/** Reads the current key, then the legacy one; never throws on blocked storage. */
export function readStoredToken(storage: TokenStorage | null | undefined): string {
  if (!storage) return "";
  try {
    for (const key of TOKEN_STORAGE_KEYS) {
      const value = storage.getItem(key);
      if (value) return value;
    }
  } catch {
    return "";
  }
  return "";
}

export const peekStoredToken = readStoredToken;

export function persistToken(
  storage: TokenStorage | null | undefined,
  token: string,
): boolean {
  if (!storage?.setItem) return false;
  try {
    storage.setItem(TOKEN_STORAGE_KEYS[0], token);
    storage.removeItem?.(TOKEN_STORAGE_KEYS[1]);
    return true;
  } catch {
    return false;
  }
}
