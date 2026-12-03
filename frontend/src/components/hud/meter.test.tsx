import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Meter } from "./meter";

describe("Meter", () => {
  it("exposes an accessible progressbar with the given label", () => {
    render(<Meter label="CPU" value={42.4} />);
    const bar = screen.getByRole("progressbar", { name: "CPU" });
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(bar).toHaveAttribute("aria-valuenow", "42");
    expect(bar).toHaveAttribute("aria-valuetext", "42 %");
  });

  it("derives warn and crit levels from the provided thresholds", () => {
    const { rerender } = render(<Meter label="CPU" value={80} warnAt={75} critAt={90} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("data-level", "warn");

    rerender(<Meter label="CPU" value={91} warnAt={75} critAt={90} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("data-level", "crit");
  });

  it("marks missing data as stale and clamps out-of-range values", () => {
    const { rerender } = render(<Meter label="Temperatura" value={null} />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("data-level", "stale");
    expect(bar).toHaveAttribute("aria-valuetext", "sin datos");
    // A stale reading is indeterminate: announcing 0 % would be a lie.
    expect(bar).not.toHaveAttribute("aria-valuenow");

    rerender(<Meter label="Temperatura" value={150} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
  });

  it("accepts an explicit value text and level", () => {
    render(<Meter label="Temperatura" value={48.2} level="ok" valueText="48,2 °C" />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuetext", "48,2 °C");
    expect(bar).toHaveAttribute("data-level", "ok");
  });
});
