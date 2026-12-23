import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";

// Never a real database: an in-memory PGlite with every drizzle/*.sql applied.
process.env.DATABASE_URL = "pglite:memory";
const OWNER = "owner@example.com";

// No Google, no Next cache: the session is the fake user each test picks with asUser().
vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let db: typeof import("@/db/client")["db"];
let s: typeof import("@/db/schema");
let q: typeof import("@/server/queries");
let a: typeof import("@/app/actions/expenses");
let access: typeof import("@/server/access");
let inv: typeof import("@/app/actions/invites");
let invites: typeof import("@/server/invites");
let signIn: typeof import("@/server/sign-in");

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  s = await import("@/db/schema");
  q = await import("@/server/queries");
  a = await import("@/app/actions/expenses");
  access = await import("@/server/access");
  inv = await import("@/app/actions/invites");
  invites = await import("@/server/invites");
  signIn = await import("@/server/sign-in");
});

const env = process.env as Record<string, string | undefined>;
/** Every following call runs as this person, who is also the owner. */
async function asUser(email: string) {
  env.OWNER_EMAIL = email;
  env.E2E_ALLOW_FAKE = "1";
  env.E2E_FAKE_USER = email;
  return access.requireUser();
}
beforeEach(async () => {
  await db.execute(sql`truncate expenses, users, invites cascade`);
  env.OWNER_EMAIL = OWNER;
});
afterEach(() => {
  delete env.E2E_FAKE_USER;
  delete env.E2E_ALLOW_FAKE;
});

const ALL = { from: "2000-01-01", before: "2100-01-01" };
const lunch = { amount: "1,250.50", category: "food" as const, note: "  Lunch ", tag: "", occurredOn: "2026-12-14" };
const digest = (p: Promise<unknown>) => p.then(() => "no throw", (e) => String(e.digest));

describe("expenses", () => {
  it("adds, edits and deletes", async () => {
    const me = await asUser(OWNER);
    const r = await a.saveExpense(lunch);
    if (!r.ok) throw new Error(r.error);
    expect(await q.listExpenses(me.id, ALL)).toEqual([{ id: r.id, amountCents: 125050, category: "food", note: "Lunch", tag: "", occurredOn: "2026-12-14" }]);
    expect(await a.saveExpense({ ...lunch, id: r.id, amount: "99", category: "fun", note: "" })).toEqual({ ok: true, id: r.id });
    expect(await q.listExpenses(me.id, ALL)).toMatchObject([{ amountCents: 9900, category: "fun", note: "" }]);
    expect(await a.deleteExpense(r.id)).toEqual({ ok: true });
    expect(await q.listExpenses(me.id, ALL)).toEqual([]);
    expect(await a.saveExpense({ ...lunch, id: r.id })).toMatchObject({ ok: false });
  });

  it("refuses bad input and writes nothing", async () => {
    await asUser(OWNER);
    for (const bad of [{ amount: "0" }, { amount: "12,50" }, { category: "rent" }, { occurredOn: "2026-02-30" }, { occurredOn: "2999-01-01" }, { note: "x".repeat(201) }, { tag: "x".repeat(41) }, { tag: undefined }, { id: "nope" }])
      expect(await a.saveExpense({ ...lunch, ...bad } as never)).toMatchObject({ ok: false, error: expect.any(String) });
    expect(await a.deleteExpense("nope")).toMatchObject({ ok: false });
    expect(await db.select().from(s.expenses)).toEqual([]);
  });

  it("lists only the window, newest first", async () => {
    const me = await asUser(OWNER);
    for (const [note, occurredOn] of [["nov", "2026-11-30"], ["old", "2026-12-01"], ["first", "2026-12-14"], ["second", "2026-12-14"]]) await a.saveExpense({ ...lunch, note, occurredOn });
    const rows = await q.listExpenses(me.id, { from: "2026-12-01", before: "2027-01-01" });
    expect(rows.map((r) => r.note)).toEqual(["second", "first", "old"]);
  });

  it("can't touch another account's expenses", async () => {
    const me = await asUser(OWNER);
    const r = await a.saveExpense(lunch);
    if (!r.ok) throw new Error(r.error);
    const other = await asUser("other@example.com");
    expect(await q.listExpenses(other.id, ALL)).toEqual([]);
    expect(await a.saveExpense({ ...lunch, id: r.id, amount: "1" })).toMatchObject({ ok: false });
    await a.deleteExpense(r.id);
    expect(await q.listExpenses(me.id, ALL)).toMatchObject([{ amountCents: 125050 }]);
  });
});

describe("tags", () => {
  const add = async (over: Partial<typeof lunch>) => {
    const r = await a.saveExpense({ ...lunch, ...over });
    if (!r.ok) throw new Error(r.error);
    return r.id;
  };

  it("totals a tag across months, most recently used first", async () => {
    const me = await asUser(OWNER);
    await add({ amount: "100", tag: "Office", occurredOn: "2026-11-02" });
    await add({ amount: "5000", tag: "Siargao trip", occurredOn: "2026-11-20" });
    await add({ amount: "300", tag: "Siargao trip", occurredOn: "2026-12-02" });
    await add({ amount: "7", tag: "" });
    expect(await q.listTags(me.id)).toEqual([
      { tag: "Siargao trip", cents: 530000, first: "2026-11-20", last: "2026-12-02" },
      { tag: "Office", cents: 10000, first: "2026-11-02", last: "2026-11-02" },
    ]);
    expect((await q.listTagExpenses(me.id, "siargao TRIP")).map((e) => e.amountCents)).toEqual([30000, 500000]);
  });

  it("tidies spaces and reuses the spelling already in use", async () => {
    const me = await asUser(OWNER);
    const id = await add({ tag: "  siargao   trip " });
    expect(await q.listTags(me.id)).toMatchObject([{ tag: "siargao trip" }]);
    await add({ id, tag: "Siargao trip" } as never); // the only one: its spelling can change
    await add({ tag: "SIARGAO TRIP" });
    expect(await q.listTags(me.id)).toMatchObject([{ tag: "Siargao trip", cents: 250100 }]);
  });

  it("can be changed and removed", async () => {
    const me = await asUser(OWNER);
    const id = await add({ tag: "Siargao trip" });
    await add({ id, tag: "" } as never);
    expect(await q.listTags(me.id)).toEqual([]);
  });

  it("stay within one account", async () => {
    await asUser(OWNER);
    await add({ tag: "Siargao trip" });
    const other = await asUser("other@example.com");
    expect(await q.listTags(other.id)).toEqual([]);
    expect(await q.listTagExpenses(other.id, "Siargao trip")).toEqual([]);
    await add({ tag: "SIARGAO trip" });
    expect(await q.listTags(other.id)).toMatchObject([{ tag: "SIARGAO trip" }]);
  });
});

describe("friends", () => {
  const FRIEND = "friend@example.com";
  /** Signed in as a friend; the owner stays the owner. */
  const asFriend = () => {
    env.E2E_FAKE_USER = FRIEND;
  };

  it("an invited friend can sign in and use the app until removed; expenses survive that", async () => {
    await asUser(OWNER);
    expect(await inv.inviteFriend("  Friend@Example.com ")).toEqual({ ok: true, email: FRIEND });
    expect(await inv.inviteFriend(FRIEND)).toMatchObject({ ok: true });
    expect(await invites.listInvites()).toEqual([{ email: FRIEND, joined: false }]);
    expect(await signIn.handleSignIn({ email: FRIEND, emailVerified: false })).toBe(false);
    expect(await signIn.handleSignIn({ email: "Friend@example.com", emailVerified: true })).toBe(true);
    expect(await invites.listInvites()).toEqual([{ email: FRIEND, joined: true }]);

    asFriend();
    const friend = await access.requireUser();
    expect(await a.saveExpense(lunch)).toMatchObject({ ok: true });

    const me = await asUser(OWNER);
    expect(await q.listExpenses(me.id, ALL)).toEqual([]);
    expect(await inv.removeFriend(FRIEND)).toMatchObject({ ok: true });
    expect(await signIn.handleSignIn({ email: FRIEND, emailVerified: true })).toBe(false);
    asFriend();
    expect(await digest(a.saveExpense(lunch))).toContain("/denied");
    expect(await q.listExpenses(friend.id, ALL)).toHaveLength(1);
  });

  it("only the owner can invite and remove", async () => {
    await asUser(OWNER);
    await inv.inviteFriend(FRIEND);
    asFriend();
    expect(await digest(inv.inviteFriend("third@example.com"))).toContain("/denied");
    expect(await digest(inv.removeFriend(FRIEND))).toContain("/denied");
    expect(await invites.listInvites()).toHaveLength(1);
    delete env.E2E_FAKE_USER;
    expect(await digest(inv.inviteFriend("third@example.com"))).toContain("/signin");
  });

  it("refuses what isn't a friend's address", async () => {
    await asUser(OWNER);
    for (const bad of ["", "nope", "a@b", OWNER, null as never]) expect(await inv.inviteFriend(bad)).toMatchObject({ ok: false, error: expect.any(String) });
    expect(await invites.listInvites()).toEqual([]);
  });
});

describe("access", () => {
  it("without invites, signs in only the owner, with a verified email", async () => {
    expect(await signIn.handleSignIn({ email: "other@example.com", emailVerified: true })).toBe(false);
    expect(await signIn.handleSignIn({ email: OWNER, emailVerified: false })).toBe(false);
    env.OWNER_EMAIL = "";
    expect(await signIn.handleSignIn({ email: OWNER, emailVerified: true })).toBe(false);
    expect(await db.select().from(s.users)).toEqual([]);
    env.OWNER_EMAIL = OWNER;
    expect(await signIn.handleSignIn({ email: "Owner@Example.com ", emailVerified: true, name: "A" })).toBe(true);
    expect(await signIn.handleSignIn({ email: OWNER, emailVerified: true, name: "B" })).toBe(true);
    expect(await db.select().from(s.users)).toMatchObject([{ email: OWNER, name: "B" }]);
  });
  it("without a session every action goes to sign-in; a former owner is refused", async () => {
    expect(await digest(a.saveExpense(lunch))).toContain("/signin");
    expect(await digest(a.deleteExpense("x"))).toContain("/signin");
    await asUser(OWNER);
    env.OWNER_EMAIL = "new@example.com";
    expect(await digest(a.saveExpense(lunch))).toContain("/denied");
  });
});
