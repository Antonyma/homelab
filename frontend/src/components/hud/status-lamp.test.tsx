import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusLamp } from "./status-lamp";

describe("StatusLamp", () => {
  it("is decorative when it has no label", () => {
    const { container } = render(<StatusLamp level="ok" />);
    const lamp = container.firstElementChild as HTMLElement;
    expect(lamp).toHaveAttribute("aria-hidden", "true");
    expect(lamp).not.toHaveAttribute("role");
    expect(lamp).toHaveAttribute("data-level", "ok");
  });

  it("exposes an image role when labelled", () => {
    render(<StatusLamp level="crit" label="Crítico" />);
    const lamp = screen.getByRole("img", { name: "Crítico" });
    expect(lamp).toHaveAttribute("data-level", "crit");
    expect(lamp).not.toHaveAttribute("aria-hidden");
  });
});
