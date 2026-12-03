import { describe, expect, it, vi } from "vitest";
import { readHiddenContainers } from "./hidden";

function storage(entries: Record<string, string>) {
  return {
    getItem: (key: string) => entries[key] ?? null,
  };
}

describe("hidden containers", () => {
  it("uses the defaultVisible false entries when nothing is stored", () => {
    expect(readHiddenContainers(null)).toEqual(
      new Set(["psclient", "repocket", "honeygain", "pawnsapp"]),
    );
  });

  it("reads the current key first and the legacy key as fallback", () => {
    expect(
      readHiddenContainers(storage({ homelabdeck_hidden: JSON.stringify(["vaultwarden"]) })),
    ).toEqual(new Set(["vaultwarden"]));
    expect(
      readHiddenContainers(
        storage({
          homelabdeck_hidden: JSON.stringify([]),
          neondeck_hidden_containers: JSON.stringify(["dozzle"]),
        }),
      ),
    ).toEqual(new Set());
    expect(
      readHiddenContainers(storage({ neondeck_hidden_containers: JSON.stringify(["dozzle"]) })),
    ).toEqual(new Set(["dozzle"]));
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
});
