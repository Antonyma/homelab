import { describe, expect, it } from "vitest";
import { formatVersion } from "./version";

describe("formatVersion", () => {
  it("renders major.minor from the build-time package version", () => {
    expect(formatVersion("2.2.0")).toBe("v2.2");
    expect(formatVersion("10.4.9")).toBe("v10.4");
    expect(formatVersion("2.2.0-beta.3")).toBe("v2.2");
  });

  it("falls back to v0.0 when the version is missing or malformed", () => {
    expect(formatVersion(undefined)).toBe("v0.0");
    expect(formatVersion(null)).toBe("v0.0");
    expect(formatVersion("")).toBe("v0.0");
    expect(formatVersion("dev")).toBe("v0.0");
  });
});
