// Browser flow for two accounts on one phone, offline too, and how long sessions last. Real sessions
// (cookies signed like Auth.js does after Google) against a throwaway dev server and database.
//
//   NODE_PATH=$(npm root -g) node scripts/e2e/accounts.cjs
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { chromium, devices } = require("playwright");

const ROOT = path.resolve(__dirname, "../..");
const ME = { id: "11111111-1111-4111-8111-111111111111", email: "me@example.test" };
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
  for (const u of [ME, FRIEND]) await pg.query("insert into users (id, email) values ($1, $2)", [u.id, u.email]);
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
    env: { ...process.env, NODE_ENV: "development", DATABASE_URL: `pglite:${path.join(tmp, "db")}`, AUTH_SECRET: SECRET, E2E_ALLOW_FAKE: "", E2E_FAKE_USER: "" },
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
    const step = async (name, fn) => {
      await fn();
      console.log("PASS " + name);
    };
    const session = async (u, maxAge) => {
      // Every answer renews the cookie, so a request still under way could bring the last person's back.
      if (!ctx.isOffline) await p.goto(base + "/offline.html", { waitUntil: "networkidle" });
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
      await p.locator(".tray[open]").getByRole("button", { name: "Add expense" }).click();
      await p.locator(".tray[open]").waitFor({ state: "hidden" });
      await p.getByText(text, { exact: true }).waitFor();
    };
    const copyOf = (u) => p.waitForFunction((id) => JSON.parse(localStorage.getItem("magkano:snapshot") || "{}").user === id, u.id);

    await step("I log one expense online and one offline", async () => {
      await session(ME);
      await open();
      await p.evaluate(async () => {
        await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
      });
      await p.waitForFunction(async () => !!(await caches.match("/offline", { ignoreVary: true })), null, { timeout: 60000 });
      await p.reload({ waitUntil: "networkidle" });
      await p.getByRole("button", { name: "Not now" }).click();
      await add("100", "Mine online");
      await p.getByText("Expense added").waitFor();
      await copyOf(ME);
      await offline(true);
      await add("50", "Mine offline");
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
      assert.equal(await p.getByText(/^Mine/).count(), 0);
      assert.match(await p.locator(".balance__amount").innerText(), /₱7\.00/);
    });
    await step("the friend's export loads, also when Settings is the first page opened", async () => {
      await offline(false);
      // The offline page swaps itself for the real one first.
      await p.locator(".offline-note").waitFor({ state: "detached" });
      await p.waitForLoadState("networkidle");
      await p.evaluate(() => localStorage.removeItem("magkano:account"));
      await open("/settings");
      const answer = p.waitForResponse((r) => r.url().includes("/api/offline") && r.request().method() === "GET");
      await p.getByRole("button", { name: /export/i }).click();
      const { expenses } = await (await answer).json();
      assert.deepEqual(expenses.map((e) => e.note), ["Friend online"]);
    });
    await step("I'm back: the unsent expense syncs to my account", async () => {
      await session(ME);
      await open();
      await p.getByText("Mine offline").waitFor();
      await p.getByText("Not synced yet").waitFor({ state: "detached" });
      assert.equal(await p.getByText("Friend online").count(), 0);
      const { expenses } = await (await ctx.request.get(`${base}/api/offline?user=${ME.id}`)).json();
      assert.deepEqual(expenses.map((e) => e.note), ["Mine offline", "Mine online"]);
      assert.equal((await ctx.request.get(`${base}/api/offline?user=${FRIEND.id}`)).status(), 409);
    });
    await step("a session lasts 30 days, counted again from every visit", async () => {
      const daysLeft = async () => ((await ctx.cookies(base)).find((c) => c.name === COOKIE).expires - Date.now() / 1000) / 86400;
      await session(ME, 60 * 60 * 24); // one day left
      await open();
      await p.getByText("Mine online").waitFor();
      assert.ok(Math.abs((await daysLeft()) - 30) < 0.1, `${await daysLeft()} days`);
      await session(ME, -60);
      await open();
      await p.getByRole("button", { name: "Continue with Google" }).waitFor();
      await session(ME);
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
