import { describe, expect, it, vi } from "vitest";
import { peekStoredToken, persistToken, readStoredToken } from "./storage";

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

  it("peeks the stored token without throwing", () => {
    expect(peekStoredToken(storageWith({ homelabdeck_token: "abc" }))).toBe("abc");
    expect(peekStoredToken(null)).toBe("");
  });

  it("writes the current key and removes the legacy key", () => {
    const storage = storageWith({});
    const ok = persistToken(storage, "abc");
    expect(ok).toBe(true);
    expect(storage.setItem).toHaveBeenCalledWith("homelabdeck_token", "abc");
    expect(storage.removeItem).toHaveBeenCalledWith("neondeck_token");
  });
});
