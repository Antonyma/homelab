import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BezelPanel } from "./bezel-panel";

describe("BezelPanel", () => {
  it("renders its children with four corner marks by default", () => {
    render(
      <BezelPanel>
        <p>Telemetría</p>
      </BezelPanel>,
    );
    const content = screen.getByText("Telemetría");
    const panel = content.closest("[data-bezel]") as HTMLElement;
    expect(panel).toHaveAttribute("data-bezel", "true");
    expect(panel.querySelectorAll("[data-corner]")).toHaveLength(4);
  });

  it("can render square with no corner marks", () => {
    render(
      <BezelPanel bezel={false} corners={false}>
        <p>Denso</p>
      </BezelPanel>,
    );
    const panel = screen.getByText("Denso").closest("[data-bezel]") as HTMLElement;
    expect(panel).toHaveAttribute("data-bezel", "false");
    expect(panel.querySelectorAll("[data-corner]")).toHaveLength(0);
  });
});
