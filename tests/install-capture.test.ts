import { describe, expect, it, vi } from "vitest";
import { INSTALL_BOOTSTRAP, installSnapshot } from "@/lib/install-capture";

/** A stand-in window: records listeners and events the bootstrap dispatches. */
function fakeWindow() {
  const handlers: Record<string, (e?: unknown) => void> = {};
  const dispatched: string[] = [];
  const win = {
    addEventListener: (type: string, fn: (e?: unknown) => void) => (handlers[type] = fn),
    dispatchEvent: (e: { type: string }) => (dispatched.push(e.type), true),
    Event: class {
      constructor(public type: string) {}
    },
  } as Record<string, unknown>;
  new Function("window", INSTALL_BOOTSTRAP)(win);
  return { win, handlers, dispatched };
}

describe("install prompt capture (runs in <head>, before the app loads)", () => {
  it("keeps Chrome's early install prompt for Home", () => {
    const { win, handlers, dispatched } = fakeWindow();
    expect(installSnapshot(win)).toEqual({ canPrompt: false, installed: false });
    const ev = { preventDefault: vi.fn() };
    handlers.beforeinstallprompt(ev);
    expect(ev.preventDefault).toHaveBeenCalled();
    expect(installSnapshot(win)).toEqual({ canPrompt: true, installed: false });
    expect(dispatched).toContain("magkano-install-change");
  });

  it("remembers an install for the rest of the visit", () => {
    const { win, handlers } = fakeWindow();
    handlers.beforeinstallprompt({ preventDefault() {} });
    handlers.appinstalled();
    expect(installSnapshot(win)).toEqual({ canPrompt: false, installed: true });
  });

  it("is harmless without the bootstrap", () => {
    expect(installSnapshot({})).toEqual({ canPrompt: false, installed: false });
  });
});
