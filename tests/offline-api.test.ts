import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";

// Never a real database: an in-memory PGlite with every drizzle/*.sql applied.
process.env.DATABASE_URL = "pglite:memory";
const OWNER = "owner@example.com";
vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }));

let db: typeof import("@/db/client")["db"];
let access: typeof import("@/server/access");
let route: typeof import("@/app/api/offline/route");
beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  access = await import("@/server/access");
  route = await import("@/app/api/offline/route");
});

const env = process.env as Record<string, string | undefined>;
const asUser = (email: string) => {
  env.OWNER_EMAIL = email;
  env.E2E_ALLOW_FAKE = "1";
  env.E2E_FAKE_USER = email;
};
beforeEach(async () => {
  await db.execute(sql`truncate expenses, users cascade`);
  asUser(OWNER);
});
afterEach(() => {
  delete env.E2E_FAKE_USER;
  delete env.E2E_ALLOW_FAKE;
});

const ID = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const lunch = { id: ID, amount: "185.00", category: "food", note: "Lunch", tag: "", occurredOn: "2026-12-14" };
const post = async (body: unknown) => {
  const res = await route.POST(new Request("http://x/api/offline", { method: "POST", body: JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
};
const get = async (have = "") => (await route.GET(new Request(`http://x/api/offline?have=${encodeURIComponent(have)}`))).json();

describe("offline API", () => {
  it("saves an expense once, however often the same one is sent", async () => {
    expect(await post({ saves: [lunch], deletes: [] })).toEqual({ status: 200, body: { refused: {} } });
    await post({ saves: [lunch], deletes: [] });
    expect((await get()).expenses).toEqual([{ id: ID, amountCents: 18500, category: "food", note: "Lunch", tag: "", occurredOn: "2026-12-14" }]);
  });

  it("a resend with changes updates the saved one", async () => {
    await post({ saves: [lunch], deletes: [] });
    await post({ saves: [{ ...lunch, amount: "200.00" }], deletes: [] });
    expect((await get()).expenses).toMatchObject([{ id: ID, amountCents: 20000 }]);
  });

  it("deletes, also what is already gone", async () => {
    await post({ saves: [lunch], deletes: [] });
    await post({ saves: [], deletes: [ID] });
    expect((await post({ saves: [], deletes: [ID] })).status).toBe(200);
    expect((await get()).expenses).toEqual([]);
  });

  it("refuses a bad expense by id and still saves the others", async () => {
    const { body } = await post({ saves: [{ ...lunch, amount: "0" }, { ...lunch, id: ID2 }], deletes: [] });
    expect(body.refused).toEqual({ [ID]: "Amount must be more than zero." });
    expect((await get()).expenses).toMatchObject([{ id: ID2 }]);
  });

  it("refuses a malformed request", async () => {
    expect((await post({ saves: [{ amount: "1" }] })).status).toBe(400);
    expect((await post(null)).status).toBe(400);
  });

  it("reuses a tag's spelling", async () => {
    await post({ saves: [{ ...lunch, tag: "Siargao trip" }, { ...lunch, id: ID2, tag: "SIARGAO trip" }], deletes: [] });
    expect((await get()).expenses.map((e: { tag: string }) => e.tag)).toEqual(["Siargao trip", "Siargao trip"]);
  });

  it("sends the expenses only when they changed", async () => {
    await post({ saves: [lunch], deletes: [] });
    const { version } = await get();
    expect(await get(version)).toEqual({ version });
    await post({ saves: [{ ...lunch, note: "x" }], deletes: [] });
    expect((await get(version)).expenses).toMatchObject([{ note: "x" }]);
  });

  it("can't touch another account's expenses", async () => {
    await post({ saves: [lunch], deletes: [] });
    asUser("other@example.com");
    expect((await get()).expenses).toEqual([]);
    const { body } = await post({ saves: [{ ...lunch, amount: "1.00" }], deletes: [ID] });
    expect(Object.keys(body.refused)).toEqual([ID]);
    asUser(OWNER);
    expect((await get()).expenses).toMatchObject([{ amountCents: 18500 }]);
  });

  it("answers only for the account the phone means", async () => {
    const url = (user: string) => `http://x/api/offline?user=${user}`;
    const body = JSON.stringify({ saves: [lunch], deletes: [] });
    const me = await access.requireUser();
    const other = "33333333-3333-4333-8333-333333333333";
    expect((await route.POST(new Request(url(other), { method: "POST", body }))).status).toBe(409);
    expect((await route.GET(new Request(url(other)))).status).toBe(409);
    expect((await get()).expenses).toEqual([]);
    expect((await route.POST(new Request(url(me.id), { method: "POST", body }))).status).toBe(200);
    expect((await (await route.GET(new Request(url(me.id)))).json()).expenses).toHaveLength(1);
  });

  it("needs a session", async () => {
    delete env.E2E_FAKE_USER;
    await expect(post({ saves: [lunch], deletes: [] })).rejects.toMatchObject({ digest: expect.stringContaining("/signin") });
    await expect(get()).rejects.toMatchObject({ digest: expect.stringContaining("/signin") });
  });
});
