import { describe, expect, it, vi } from "vitest";
import { clearStoredToken, persistToken, readStoredToken } from "./storage";

function storageWith(entries: Record<string, string>) {
  return {
    getItem: (key: string) => entries[key] ?? null,
    setItem: vi.fn(),
    removeItem: vi.fn(),
  };
}

describe("token storage", () => {
  it("prefers the current key and falls back to the legacy one", () => {
    expect(readStoredToken(storageWith({ homelabdeck_token: "new", neondeck_token: "old" }))).toBe(
      "new",
    );
    expect(readStoredToken(storageWith({ neondeck_token: "old" }))).toBe("old");
    expect(readStoredToken(storageWith({}))).toBe("");
  });

  it("survives unavailable storage", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readStoredToken(broken)).toBe("");
    expect(readStoredToken(null)).toBe("");
  });

  it("clears both keys and tolerates missing storage", () => {
    const storage = storageWith({ homelabdeck_token: "abc" });
    clearStoredToken(storage);
    expect(storage.removeItem).toHaveBeenCalledWith("homelabdeck_token");
    expect(storage.removeItem).toHaveBeenCalledWith("neondeck_token");
    expect(() => clearStoredToken(null)).not.toThrow();
  });

  it("writes the current key and removes the legacy key", () => {
    const storage = storageWith({});
    const ok = persistToken(storage, "abc");
    expect(ok).toBe(true);
    expect(storage.setItem).toHaveBeenCalledWith("homelabdeck_token", "abc");
    expect(storage.removeItem).toHaveBeenCalledWith("neondeck_token");
  });
});
