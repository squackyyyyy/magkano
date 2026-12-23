import { describe, expect, it } from "vitest";
import { LIVE_BOOTSTRAP, liveUrl, OPENING_SCRIPT } from "@/lib/opening";

/** Runs the two inline scripts the way the /offline page does, at `href`. */
function open(href: string) {
  const win: Record<string, unknown> = {};
  const location = { href, pathname: new URL(href).pathname, replaced: [] as string[], replace: (u: string) => void location.replaced.push(u) };
  const history = { state: null, shown: null as string | null, replaceState: (_s: unknown, _t: string, u: string) => void (history.shown = u) };
  const now = (f: () => void) => f();
  for (const script of [LIVE_BOOTSTRAP, OPENING_SCRIPT])
    new Function("window", "location", "history", "requestAnimationFrame", "setTimeout", script)(win, location, history, now, now);
  return { loads: location.replaced, address: history.shown, opening: !!win.__magkanoOpening };
}

describe("opening the app", () => {
  it("loads the real page once, for the same month or tag", () => {
    expect(open("https://m.test/")).toEqual({ loads: ["/?live=1"], address: null, opening: true });
    expect(open("https://m.test/?month=2026-11").loads).toEqual(["/?month=2026-11&live=1"]);
  });

  it("never loads again when the server couldn't be reached, and tidies the address", () => {
    expect(open("https://m.test/?tag=Siargao+trip&live=1")).toEqual({ loads: [], address: "/?tag=Siargao+trip", opening: false });
    expect(open("https://m.test/?live=1").address).toBe("/");
  });

  it("leaves other addresses alone", () => {
    expect(open("https://m.test/offline")).toEqual({ loads: [], address: null, opening: false });
  });

  it("liveUrl keeps the rest of the address", () => {
    expect(liveUrl("/")).toBe("/?live=1");
    expect(liveUrl("/?month=2026-11")).toBe("/?month=2026-11&live=1");
  });
});
