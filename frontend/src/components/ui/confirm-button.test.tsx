import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmButton } from "./confirm-button";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("ConfirmButton", () => {
  it("arms on the first click, confirms on the second and disarms after a timeout", () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmButton onConfirm={onConfirm} confirmLabel="¿Seguro?" timeoutMs={1000}>
        Borrar
      </ConfirmButton>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Borrar" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole("button")).toHaveTextContent("¿Seguro?");

    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(screen.getByRole("button")).toHaveTextContent("Borrar");

    fireEvent.click(screen.getByRole("button"));
    fireEvent.click(screen.getByRole("button"));
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
