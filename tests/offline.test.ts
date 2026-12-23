import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ExpenseItem } from "@/server/queries";

class FakeStorage {
  map = new Map<string, string>();
  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
}

let o: typeof import("@/lib/offline");
let s: typeof import("@/lib/sync");
/** The server: remembers what it was sent; `down` drops requests, `loseReply` drops only the answer. */
let server: { rows: Map<string, unknown>; posts: { saves: { id: string }[]; deletes: string[] }[]; down: boolean; loseReply: boolean; refuse: Record<string, string>; redirect: boolean; signedIn: string; during?: () => void };

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal("localStorage", new FakeStorage());
  server = { rows: new Map(), posts: [], down: false, loseReply: false, refuse: {}, redirect: false, signedIn: "me" };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (server.down) throw new TypeError("Failed to fetch");
    if (server.redirect) return { type: "opaqueredirect", ok: false, headers: new Headers() };
    if (new URL(url, "http://x").searchParams.get("user") !== server.signedIn) return Response.json({}, { status: 409 });
    if (init?.method === "POST") {
      const body = JSON.parse(init.body as string);
      server.posts.push(body);
      server.during?.();
      for (const e of body.saves) if (!server.refuse[e.id]) server.rows.set(e.id, e);
      for (const id of body.deletes) server.rows.delete(id);
      if (server.loseReply) throw new TypeError("Failed to fetch");
      return Response.json({ refused: server.refuse });
    }
    const version = `v${server.posts.length}`;
    return Response.json(new URL(url, "http://x").searchParams.get("have") === version ? { version } : { version, expenses: [item("s1")] });
  });
  o = await import("@/lib/offline");
  s = await import("@/lib/sync");
  o.setAccount("me", true);
});

const item = (id: string, over: Partial<ExpenseItem> = {}): ExpenseItem => ({ id, amountCents: 100, category: "food", note: "", tag: "", occurredOn: "2026-12-20", ...over });
const queuedIds = () => o.readQueue().map((q) => q.id);

describe("queue", () => {
  it("survives a restart of the app", async () => {
    o.enqueue(item("a"));
    vi.resetModules();
    expect((await import("@/lib/offline")).readQueue()).toMatchObject([{ id: "a", amountCents: 100 }]);
  });
  it("keeps the order things were added in, also after an edit", () => {
    vi.useFakeTimers();
    for (const id of ["b", "a", "c"]) { o.enqueue(item(id)); vi.advanceTimersByTime(5); }
    o.enqueue(item("b", { note: "edited" }));
    vi.useRealTimers();
    expect(queuedIds()).toEqual(["b", "a", "c"]);
  });
  it("ignores damaged entries", () => {
    localStorage.setItem("magkano:queued:x", "{oops");
    o.enqueue(item("a"));
    expect(queuedIds()).toEqual(["a"]);
  });
  it("makes room by dropping the offline copy when storage is full", () => {
    o.writeSnapshot({ user: "me", version: "v", expenses: [item("s1")] });
    const set = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (k, v) => {
      if (localStorage.getItem("magkano:snapshot")) throw new Error("QuotaExceededError");
      set(k, v);
    };
    o.enqueue(item("a"));
    expect(queuedIds()).toEqual(["a"]);
  });
});

describe("push", () => {
  it("sends what's queued in order, then empties the queue", async () => {
    o.enqueue(item("a", { amountCents: 125050 }));
    o.enqueue(item("b"));
    expect(await s.push()).toEqual({ status: "online", sent: 2 });
    expect(server.posts[0].saves).toMatchObject([{ id: "a", amount: "1250.50" }, { id: "b" }]);
    expect(queuedIds()).toEqual([]);
  });
  it("keeps everything while offline", async () => {
    server.down = true;
    o.enqueue(item("a"));
    expect((await s.push()).status).toBe("offline");
    expect(queuedIds()).toEqual(["a"]);
  });
  it("keeps everything when signed out", async () => {
    server.redirect = true;
    o.enqueue(item("a"));
    expect((await s.push()).status).toBe("signedOut");
    expect(queuedIds()).toEqual(["a"]);
  });
  it("a lost reply leads to a resend of the same id", async () => {
    server.loseReply = true;
    o.enqueue(item("a"));
    await s.push();
    expect(queuedIds()).toEqual(["a"]);
    server.loseReply = false;
    await s.push();
    expect(server.posts.map((p) => p.saves[0].id)).toEqual(["a", "a"]);
    expect(server.rows.size).toBe(1);
    expect(queuedIds()).toEqual([]);
  });
  it("sends an edit made while the first version was on its way", async () => {
    o.enqueue(item("a"));
    server.during = () => { server.during = undefined; o.enqueue(item("a", { note: "later" })); };
    await s.push();
    expect(server.rows.get("a")).toMatchObject({ note: "later" });
    expect(queuedIds()).toEqual([]);
  });
  it("keeps a refused expense with its reason, and doesn't resend it until it's edited", async () => {
    server.refuse = { a: "Bad date." };
    o.enqueue(item("a"));
    o.enqueue(item("b"));
    await s.push();
    expect(o.readQueue()).toMatchObject([{ id: "a", error: "Bad date." }]);
    await s.push();
    expect(server.posts).toHaveLength(1);
    server.refuse = {};
    o.enqueue(item("a"));
    await s.push();
    expect(queuedIds()).toEqual([]);
  });
  it("two pushes at once send each expense once", async () => {
    o.enqueue(item("a"));
    await Promise.all([s.push(), s.push()]);
    expect(server.posts).toHaveLength(1);
  });
  it("adds what was sent to the offline copy, for the next offline start", async () => {
    await (await s.pull()).done;
    o.enqueue(item("a"));
    await s.push();
    expect(o.readSnapshot()?.expenses.map((e) => e.id)).toEqual(["a", "s1"]);
    expect(o.readSnapshot()?.version).toBe("");
  });
});

describe("discard", () => {
  it("forgets an expense that was never sent", async () => {
    o.enqueue(item("a"));
    o.discard("a");
    await s.push();
    expect(server.posts).toEqual([]);
  });
  it("deletes on the server when an earlier try may have arrived", async () => {
    server.loseReply = true;
    o.enqueue(item("a"));
    await s.push();
    server.loseReply = false;
    o.discard("a");
    expect(o.withQueued([item("a")], o.readOverlay())).toEqual([]);
    await s.push();
    expect(server.rows.size).toBe(0);
    expect(o.readQueue()).toEqual([]);
  });
});

describe("pull", () => {
  it("stores the expenses and the time, and keeps them when nothing changed or offline", async () => {
    await (await s.pull()).done;
    expect(o.readSnapshot()).toMatchObject({ version: "v0", expenses: [{ id: "s1" }] });
    expect(o.lastSynced()).toBeGreaterThan(0);
    await (await s.pull()).done;
    server.down = true;
    expect((await s.pull()).status).toBe("offline");
    expect(o.readSnapshot()?.expenses).toHaveLength(1);
  });
});

describe("overlay", () => {
  it("shows a just-sent expense until the page has it", async () => {
    o.enqueue(item("a"));
    await s.push();
    expect(o.readOverlay()).toMatchObject([{ id: "a", sent: true }]);
    o.dropSent(["a"]);
    expect(o.readOverlay()).toEqual([]);
  });
  it("puts queued expenses first on their date and replaces the server's copy", () => {
    o.enqueue(item("q", { occurredOn: "2026-12-19" }));
    o.enqueue(item("s1", { note: "mine" }));
    const list = o.withQueued([item("s0", { occurredOn: "2026-12-21" }), item("s1"), item("s2", { occurredOn: "2026-12-19" })], o.readOverlay());
    expect(list.map((e) => e.id)).toEqual(["s0", "s1", "q", "s2"]);
    expect(list[1].note).toBe("mine");
  });
});

describe("accounts on one phone", () => {
  it("shows and sends only the signed-in person's expenses, and keeps the other's", async () => {
    await (await s.pull()).done;
    o.enqueue(item("mine"));
    server.signedIn = "friend";
    o.setAccount("friend", false);
    expect(o.readSnapshot()).toBeNull();
    expect(o.lastSynced()).toBe(0);
    expect(o.readOverlay()).toEqual([]);
    o.enqueue(item("theirs"));
    await s.push();
    expect([...server.rows.keys()]).toEqual(["theirs"]);
    server.signedIn = "me";
    o.setAccount("me", true);
    expect(o.readOverlay().map((q) => q.id)).toEqual(["mine"]);
    await s.push();
    expect([...server.rows.keys()]).toEqual(["theirs", "mine"]);
  });
  it("sends and stores nothing when someone else signed in meanwhile", async () => {
    o.enqueue(item("mine"));
    server.signedIn = "friend"; // in another tab
    expect(await s.push()).toEqual({ status: "signedOut", sent: 0 });
    expect((await s.pull()).status).toBe("signedOut");
    expect(server.rows.size).toBe(0);
    expect(o.readSnapshot()).toBeNull();
    expect(queuedIds()).toEqual(["mine"]);
  });
  it("the offline page goes by who used the app last", async () => {
    await (await s.pull()).done;
    vi.resetModules();
    const next = await import("@/lib/offline");
    expect(next.readSnapshot()?.expenses.map((e) => e.id)).toEqual(["s1"]);
  });
  it("gives expenses queued before friends could join to the owner only", () => {
    localStorage.setItem("magkano:queued:old", JSON.stringify({ ...item("old"), at: 1 }));
    o.setAccount("friend", false);
    expect(queuedIds()).toEqual([]);
    o.setAccount("me", true);
    expect(queuedIds()).toEqual(["old"]);
  });
});

describe("tagTotals", () => {
  it("adds up each tag, whatever its case, most recent first", () => {
    expect(
      o.tagTotals([item("1", { tag: "Trip", occurredOn: "2026-12-20" }), item("2"), item("3", { tag: "Office", occurredOn: "2026-12-02" }), item("4", { tag: "trip", occurredOn: "2026-11-01" })]),
    ).toEqual([
      { tag: "Trip", cents: 200, first: "2026-11-01", last: "2026-12-20" },
      { tag: "Office", cents: 100, first: "2026-12-02", last: "2026-12-02" },
    ]);
  });
});
