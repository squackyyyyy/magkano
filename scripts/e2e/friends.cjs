// Browser flow for friends: invite, two accounts on one phone (offline too), remove. Real sessions
// (cookies signed like Auth.js does after Google) against a throwaway dev server and database.
//
//   NODE_PATH=$(npm root -g) node scripts/e2e/friends.cjs [screenshot-dir]
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { chromium, devices } = require("playwright");

const ROOT = path.resolve(__dirname, "../..");
const SHOTS = process.argv[2];
const OWNER = { id: "11111111-1111-4111-8111-111111111111", email: "owner@example.test" };
const FRIEND = { id: "22222222-2222-4222-8222-222222222222", email: "friend@example.test" };
const SECRET = "dev-only-secret";
const COOKIE = "authjs.session-token";

const freePort = () =>
  new Promise((res) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
  });

/** A database in which both have signed in with Google before. */
async function seed(dir) {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = new PGlite(dir);
  await pg.exec(`create table "__pglite_migrations" ("name" text primary key, "applied_at" timestamptz not null default now())`);
  for (const f of fs.readdirSync(path.join(ROOT, "drizzle")).filter((f) => f.endsWith(".sql")).sort()) {
    await pg.exec(fs.readFileSync(path.join(ROOT, "drizzle", f), "utf8"));
    await pg.query(`insert into "__pglite_migrations" (name) values ($1)`, [f]);
  }
  for (const u of [OWNER, FRIEND]) await pg.query("insert into users (id, email) values ($1, $2)", [u.id, u.email]);
  await pg.close();
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "magkano-e2e-"));
  await seed(path.join(tmp, "db"));
  const { encode } = await import("next-auth/jwt");
  const port = await freePort();
  const base = `http://localhost:${port}`;
  const server = spawn("npx", ["next", "dev", "-p", String(port)], {
    cwd: ROOT,
    detached: true,
    stdio: "ignore",
    env: { ...process.env, NODE_ENV: "development", DATABASE_URL: `pglite:${path.join(tmp, "db")}`, AUTH_SECRET: SECRET, OWNER_EMAIL: OWNER.email, E2E_ALLOW_FAKE: "", E2E_FAKE_USER: "" },
  });
  let browser;
  try {
    for (let i = 0; ; i++) {
      if (await fetch(base + "/signin").then((r) => r.ok, () => false)) break;
      if (i > 60) throw new Error("server did not start");
      await new Promise((r) => setTimeout(r, 1000));
    }
    browser = await chromium.launch();
    const ctx = await browser.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined, timezoneId: "Asia/Manila", locale: "en-US" });
    const p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    const errors = [];
    // The dev server's own reload tooling throws a bare Event while offline.
    p.on("pageerror", (e) => String(e) !== "Event" && errors.push(String(e)));
    const shot = async (n) => {
      if (!SHOTS) return;
      await p.addStyleTag({ content: "nextjs-portal { display: none }" });
      await p.waitForTimeout(700);
      await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true });
    };
    const step = async (name, fn) => {
      await fn();
      console.log("PASS " + name);
    };
    const session = async (u, maxAge) => {
      const value = await encode({ token: { uid: u.id, email: u.email, sub: u.id }, secret: SECRET, salt: COOKIE, maxAge });
      await ctx.addCookies([{ name: COOKIE, value, url: base, httpOnly: true, sameSite: "Lax" }]);
    };
    const open = (url = "/") => p.goto(base + url, { waitUntil: ctx.isOffline ? "domcontentloaded" : "networkidle" });
    const offline = async (on) => {
      ctx.isOffline = on;
      await ctx.setOffline(on);
    };
    const add = async (amount, text) => {
      await p.getByRole("button", { name: "Add expense" }).first().click();
      await p.getByLabel("Amount in PHP").fill(amount);
      await p.getByRole("radio", { name: "Food", exact: true }).check();
      await p.getByLabel("Note (optional)").fill(text);
      await p.locator(".tray").getByRole("button", { name: "Add expense" }).click();
      await p.locator(".tray").waitFor({ state: "hidden" });
      await p.getByText(text, { exact: true }).waitFor();
    };
    const copyOf = (u) => p.waitForFunction((id) => JSON.parse(localStorage.getItem("magkano:snapshot") || "{}").user === id, u.id);

    await step("without an invite: refused", async () => {
      await session(FRIEND);
      await open();
      await p.getByText("This account can’t sign in").waitFor();
      await shot("denied");
    });
    await step("the owner invites", async () => {
      await session(OWNER);
      await open("/settings");
      await p.getByLabel("Friend’s Google email").fill("nope");
      await p.getByRole("button", { name: "Invite" }).click();
      await p.getByText("Enter a valid email address.").waitFor();
      await p.getByLabel("Friend’s Google email").fill("Friend@Example.test");
      await p.getByRole("button", { name: "Invite" }).click();
      await p.getByText("friend@example.test can sign in now").waitFor();
      await p.getByText("Joined").waitFor();
      await p.getByLabel("Friend’s Google email").fill("another.friend@example.test");
      await p.getByRole("button", { name: "Invite" }).click();
      await p.getByText("Hasn’t signed in yet").waitFor();
      await shot("friends");
    });
    await step("the owner logs one expense online and one offline", async () => {
      await open();
      await p.evaluate(async () => {
        await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
      });
      await p.waitForFunction(async () => !!(await caches.match("/offline", { ignoreVary: true })), null, { timeout: 60000 });
      await p.reload({ waitUntil: "networkidle" });
      await p.getByRole("button", { name: "Not now" }).click();
      await add("100", "Owner online");
      await p.getByText("Expense added").waitFor();
      await copyOf(OWNER);
      await offline(true);
      await add("50", "Owner offline");
      await p.getByText("Not synced yet").waitFor();
    });
    await step("the friend signs in on the same phone and sees none of it, online or offline", async () => {
      await session(FRIEND);
      await offline(false);
      await open();
      await p.getByText("Nothing logged this month").waitFor();
      await add("7", "Friend online");
      await copyOf(FRIEND);
      await offline(true);
      await open();
      await p.getByText("Friend online").waitFor();
      assert.equal(await p.getByText(/^Owner/).count(), 0);
      assert.match(await p.locator(".balance__amount").innerText(), /₱7\.00/);
    });
    await step("the friend can't manage invites", async () => {
      await offline(false);
      // The offline page swaps itself for the real one first.
      await p.locator(".offline-note").waitFor({ state: "detached" });
      await p.waitForLoadState("networkidle");
      await open("/settings");
      await p.getByText(FRIEND.email).waitFor();
      assert.equal(await p.getByText("Friends", { exact: true }).count(), 0);
    });
    await step("the friend's export loads, also when Settings is the first page opened", async () => {
      await p.evaluate(() => localStorage.removeItem("magkano:account"));
      await open("/settings");
      const answer = p.waitForResponse((r) => r.url().includes("/api/offline") && r.request().method() === "GET");
      await p.getByRole("button", { name: /export/i }).click();
      const { expenses } = await (await answer).json();
      assert.deepEqual(expenses.map((e) => e.note), ["Friend online"]);
    });
    await step("the owner is back: the unsent expense syncs to the owner", async () => {
      await session(OWNER);
      await open();
      await p.getByText("Owner offline").waitFor();
      await p.getByText("Not synced yet").waitFor({ state: "detached" });
      assert.equal(await p.getByText("Friend online").count(), 0);
      const { expenses } = await (await ctx.request.get(`${base}/api/offline?user=${OWNER.id}`)).json();
      assert.deepEqual(expenses.map((e) => e.note), ["Owner offline", "Owner online"]);
      assert.equal((await ctx.request.get(`${base}/api/offline?user=${FRIEND.id}`)).status(), 409);
    });
    await step("a session lasts 30 days, counted again from every visit", async () => {
      const daysLeft = async () => ((await ctx.cookies(base)).find((c) => c.name === COOKIE).expires - Date.now() / 1000) / 86400;
      await session(OWNER, 60 * 60 * 24); // one day left
      await open();
      await p.getByText("Owner online").waitFor();
      assert.ok(Math.abs((await daysLeft()) - 30) < 0.1, `${await daysLeft()} days`);
      await session(OWNER, -60);
      await open();
      await p.getByRole("button", { name: "Continue with Google" }).waitFor();
      await session(OWNER);
    });
    await step("a removed friend is locked out", async () => {
      await open("/settings");
      await p.getByRole("button", { name: "Remove " + FRIEND.email }).click();
      await shot("remove");
      await p.getByRole("button", { name: "Remove", exact: true }).click();
      await p.getByText("can’t sign in any more").waitFor();
      await session(FRIEND);
      await open();
      await p.getByText("This account can’t sign in").waitFor();
    });
    await step("no page errors", () => assert.deepEqual(errors, []));
  } finally {
    await browser?.close();
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {}
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
})().catch((e) => {
  console.error("FAIL", e);
  process.exit(1);
});
