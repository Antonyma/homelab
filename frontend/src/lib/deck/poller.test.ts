import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPoller } from "./poller";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createPoller", () => {
  it("runs immediately and then on every interval until stopped", async () => {
    const run = vi.fn();
    const poller = createPoller({ intervalMs: 1000, run });

    poller.start();
    expect(run).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1000);
    expect(run).toHaveBeenCalledTimes(2);

    poller.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(run).toHaveBeenCalledTimes(2);
    expect(poller.active).toBe(false);
  });

  it("pauses without firing and resumes immediately", async () => {
    const run = vi.fn();
    const poller = createPoller({ intervalMs: 1000, run });

    poller.start();
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).toHaveBeenCalledTimes(2);

    poller.pause();
    await vi.advanceTimersByTimeAsync(5000);
    expect(run).toHaveBeenCalledTimes(2);

    poller.resume();
    expect(run).toHaveBeenCalledTimes(3);
    poller.stop();
  });

  it("skips work while the document is hidden", async () => {
    let hidden = true;
    const run = vi.fn();
    const poller = createPoller({ intervalMs: 1000, run, isHidden: () => hidden });

    poller.start();
    expect(run).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    expect(run).not.toHaveBeenCalled();

    hidden = false;
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).toHaveBeenCalledTimes(1);
    poller.stop();
  });

  it("never overlaps a slow run", async () => {
    let release: (() => void) | undefined;
    const run = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const poller = createPoller({ intervalMs: 1000, run });

    poller.start();
    await vi.advanceTimersByTimeAsync(5000);
    expect(run).toHaveBeenCalledTimes(1);

    release?.();
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).toHaveBeenCalledTimes(2);
    poller.stop();
  });
});

describe("createPoller · errores", () => {
  it("sigue sondeando aunque run() lance", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const run = vi.fn().mockRejectedValue(new Error("boom"));
    const poller = createPoller({ intervalMs: 1000, run });

    poller.start();
    await vi.advanceTimersByTimeAsync(3000);

    expect(run.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(error).toHaveBeenCalled();
    poller.stop();
    error.mockRestore();
  });
});
