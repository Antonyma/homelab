// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Sparkline } from "./sparkline";

describe("Sparkline", () => {
  it("draws a finite stroke for a single sample", () => {
    const { container } = render(<Sparkline data={[42]} height={20} />);
    const points = container.querySelector("polyline")?.getAttribute("points") ?? "";

    expect(points).not.toContain("NaN");
    expect(points.split(" ")).toHaveLength(2);
  });

  it("draws a second colored series with its legend label", () => {
    const { container } = render(
      <Sparkline data={[10, 20]} secondary={[30, 40]} label="CPU" secondaryLabel="RAM" />,
    );
    const lines = container.querySelectorAll("polyline");

    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveClass("sparkline__line--cpu");
    expect(lines[1]).toHaveClass("sparkline__line--ram");
    expect(screen.getByText("CPU")).toBeInTheDocument();
    expect(screen.getByText("RAM")).toBeInTheDocument();
  });

  it("shares one vertical scale between the two series", () => {
    const { container } = render(<Sparkline data={[10, 20]} secondary={[30, 40]} />);
    const lines = container.querySelectorAll("polyline");

    // Combined domain 10..40: both traces must use the same min and max.
    expect(lines[0]).toHaveAttribute("points", "0,100 100,66.7");
    expect(lines[1]).toHaveAttribute("points", "0,33.3 100,0");
  });

  it("omits the legend when there is no secondary series", () => {
    const { container } = render(<Sparkline data={[10, 20]} label="CPU" />);

    expect(container.querySelectorAll("polyline")).toHaveLength(1);
    expect(container.querySelector(".sparkline__legend")).toBeNull();
  });
});
