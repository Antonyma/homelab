export type TimerHandle = ReturnType<typeof setTimeout>;

export type PollerOptions = {
  intervalMs: number;
  run: () => void | Promise<void>;
  isHidden?: () => boolean;
  retryMs?: number;
  setTimer?: (callback: () => void, ms: number) => TimerHandle;
  clearTimer?: (handle: TimerHandle) => void;
};

export type Poller = {
  start: () => void;
  stop: () => void;
  pause: () => void;
  resume: () => void;
  readonly active: boolean;
};

/**
 * Recursive timer instead of setInterval: a slow request can never stack a
 * second run on top of the first. Hidden tabs skip the work but keep the loop
 * alive so it resumes on the next tick.
 */
export function createPoller({
  intervalMs,
  run,
  isHidden = () => false,
  retryMs = 250,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}: PollerOptions): Poller {
  let timer: TimerHandle | null = null;
  let stopped = true;
  let paused = false;
  let running = false;

  const schedule = (ms: number) => {
    if (timer !== null) clearTimer(timer);
    timer = setTimer(loop, ms);
  };

  async function loop() {
    timer = null;
    if (stopped || paused) return;
    if (isHidden()) {
      schedule(intervalMs);
      return;
    }
    if (running) {
      schedule(retryMs);
      return;
    }

    running = true;
    try {
      await run();
    } catch (error) {
      // Un fallo puntual no debe parar el bucle (antes moría con un unhandled rejection).
      console.error("[poller] run falló", error);
    } finally {
      running = false;
    }

    if (!stopped && !paused) schedule(intervalMs);
  }

  return {
    start() {
      stopped = false;
      paused = false;
      if (timer !== null) clearTimer(timer);
      void loop();
    },
    stop() {
      stopped = true;
      paused = false;
      if (timer !== null) clearTimer(timer);
      timer = null;
    },
    pause() {
      paused = true;
      if (timer !== null) clearTimer(timer);
      timer = null;
    },
    resume() {
      if (stopped) return;
      paused = false;
      void loop();
    },
    get active() {
      return !stopped;
    },
  };
}
