import { describe, expect, it, vi } from "vitest";
import { defaultHidden, readHiddenContainers, writeHiddenContainers } from "./hidden";
import type { Catalog } from "./types";

function storage(entries: Record<string, string>) {
  return { getItem: (key: string) => entries[key] ?? null };
}

const catalog: Catalog = {
  containers: {
    psclient: { label: "PSClient", icon: null, url: null, hidden: true },
    vaultwarden: { label: "Vaultwarden", icon: null, url: null, hidden: false },
  },
  qr: [],
};

describe("hidden containers", () => {
  it("derives the defaults from the catalog", () => {
    expect(defaultHidden(catalog)).toEqual(new Set(["psclient"]));
    expect(defaultHidden(null)).toEqual(new Set());
  });

  it("returns null when nothing is stored so the catalog decides", () => {
    expect(readHiddenContainers(null)).toBeNull();
    expect(readHiddenContainers(storage({}))).toBeNull();
  });

  it("reads the current key first and the legacy key as fallback", () => {
    expect(readHiddenContainers(storage({ homelabdeck_hidden: JSON.stringify(["vaultwarden"]) }))).toEqual(
      new Set(["vaultwarden"]),
    );
    expect(
      readHiddenContainers(
        storage({
          homelabdeck_hidden: JSON.stringify([]),
          neondeck_hidden_containers: JSON.stringify(["dozzle"]),
        }),
      ),
    ).toEqual(new Set());
    expect(readHiddenContainers(storage({ neondeck_hidden_containers: JSON.stringify(["dozzle", 3]) }))).toEqual(
      new Set(["dozzle"]),
    );
  });

  it("returns an empty set for corrupt or unavailable storage", () => {
    expect(readHiddenContainers(storage({ homelabdeck_hidden: "{bad json" }))).toEqual(new Set());
    expect(
      readHiddenContainers({
        getItem: vi.fn(() => {
          throw new Error("blocked");
        }),
      }),
    ).toEqual(new Set());
  });

  it("persists a sorted list under the current key", () => {
    const setItem = vi.fn();
    writeHiddenContainers({ setItem }, new Set(["b", "a"]));
    expect(setItem).toHaveBeenCalledWith("homelabdeck_hidden", '["a","b"]');
    expect(() =>
      writeHiddenContainers(
        {
          setItem: () => {
            throw new Error("quota");
          },
        },
        new Set(),
      ),
    ).not.toThrow();
  });
});
