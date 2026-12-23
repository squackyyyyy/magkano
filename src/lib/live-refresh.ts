type Options = {
  refresh: () => void;
  intervalMs: number;
  /** Ignore refresh triggers that arrive within this many ms of the last one. */
  minGapMs: number;
  doc: EventTarget & { visibilityState: DocumentVisibilityState };
  win: EventTarget;
  /** While true, background polling is skipped (foreground/online triggers still run). */
  isPaused?: () => boolean;
};

/**
 * Keeps data fresh: polls while the app is visible, and refreshes right away when the
 * app returns to the foreground, regains focus, or comes back online. Returns a dispose function.
 */
export function createLiveRefresher({ refresh, intervalMs, minGapMs, doc, win, isPaused = () => false }: Options): () => void {
  let last = -Infinity;
  const fire = () => {
    const now = Date.now();
    if (now - last < minGapMs) return;
    last = now;
    refresh();
  };
  const onWake = () => {
    if (doc.visibilityState === "visible") fire();
  };
  const timer = setInterval(() => {
    if (doc.visibilityState === "visible" && !isPaused()) fire();
  }, intervalMs);

  doc.addEventListener("visibilitychange", onWake);
  win.addEventListener("focus", onWake);
  win.addEventListener("online", onWake);

  return () => {
    clearInterval(timer);
    doc.removeEventListener("visibilitychange", onWake);
    win.removeEventListener("focus", onWake);
    win.removeEventListener("online", onWake);
  };
}
