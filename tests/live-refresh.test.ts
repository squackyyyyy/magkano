import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLiveRefresher } from "@/lib/live-refresh";

function setup(opts: { paused?: boolean } = {}) {
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" as DocumentVisibilityState });
  const win = new EventTarget();
  const refresh = vi.fn();
  let paused = opts.paused ?? false;
  const stop = createLiveRefresher({ refresh, intervalMs: 30_000, minGapMs: 2_000, doc, win, isPaused: () => paused });
  return { doc, win, refresh, stop, setPaused: (p: boolean) => (paused = p) };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createLiveRefresher", () => {
  it("refreshes every 30 seconds while visible", () => {
    const { refresh } = setup();
    vi.advanceTimersByTime(30_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(30_000);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("does not poll while the app is in the background", () => {
    const { doc, refresh } = setup();
    doc.visibilityState = "hidden";
    vi.advanceTimersByTime(90_000);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refreshes immediately when the app comes back to the foreground", () => {
    const { doc, refresh } = setup();
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(60_000);
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("refreshes when the connection comes back", () => {
    const { win, refresh } = setup();
    win.dispatchEvent(new Event("online"));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("collapses refreshes fired within 2 seconds of each other", () => {
    const { doc, win, refresh } = setup();
    doc.dispatchEvent(new Event("visibilitychange"));
    win.dispatchEvent(new Event("focus"));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("skips polling while paused (e.g. an entry form is open)", () => {
    const { refresh, setPaused } = setup({ paused: true });
    vi.advanceTimersByTime(30_000);
    expect(refresh).not.toHaveBeenCalled();
    setPaused(false);
    vi.advanceTimersByTime(30_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("stops everything when disposed", () => {
    const { win, refresh, stop } = setup();
    stop();
    vi.advanceTimersByTime(90_000);
    win.dispatchEvent(new Event("focus"));
    expect(refresh).not.toHaveBeenCalled();
  });
});
