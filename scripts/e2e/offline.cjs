// Browser flow for offline use (log, edit and delete without internet, then sync) against a throwaway
// in-memory dev server, or against BASE_URL: a server that's already running, with an empty database.
//
//   NODE_PATH=$(npm root -g) node scripts/e2e/offline.cjs [screenshot-dir]
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const net = require("node:net");
const path = require("node:path");
const { chromium, devices } = require("playwright");

const ROOT = path.resolve(__dirname, "../..");
const SHOTS = process.argv[2];
const ME = "me@example.test";

const freePort = () =>
  new Promise((res) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
  });

(async () => {
  let base = process.env.BASE_URL;
  let server, browser;
  if (!base) {
    const port = await freePort();
    base = `http://localhost:${port}`;
    server = spawn("npx", ["next", "dev", "-p", String(port)], {
      cwd: ROOT,
      detached: true,
      stdio: "ignore",
      env: { ...process.env, NODE_ENV: "development", DATABASE_URL: "pglite:memory", AUTH_SECRET: "dev-only-secret", E2E_ALLOW_FAKE: "1", E2E_FAKE_USER: ME },
    });
  }
  try {
    for (let i = 0; ; i++) {
      if (await fetch(base + "/signin").then((r) => r.ok, () => false)) break;
      if (i > 60) throw new Error("server did not start");
      await new Promise((r) => setTimeout(r, 1000));
    }
    browser = await chromium.launch();
    const ctx = await browser.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined, timezoneId: "Asia/Manila", locale: "en-US" });
    let p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    const errors = [];
    const watch = (page) =>
      page.on("pageerror", (e) => {
        // The dev server's own reload tooling throws a bare Event while offline; a production build doesn't.
        if (!server || String(e) !== "Event") errors.push(String(e));
      });
    watch(p);
    const shot = (n) => SHOTS && p.screenshot({ path: path.join(SHOTS, n + ".png") });
    const step = async (name, fn) => {
      await fn();
      console.log("PASS " + name);
    };
    const total = () => p.locator(".balance__amount").innerText();
    const rows = () => p.locator(".list .row").count();
    const note = p.locator(".offline-note");
    const add = async (amount, category, text, tag) => {
      await p.getByRole("button", { name: "Add expense" }).first().click();
      await p.getByLabel("Amount in PHP").fill(amount);
      await p.getByRole("radio", { name: category, exact: true }).check();
      await p.getByLabel("Note (optional)").fill(text);
      if (tag) await p.getByLabel("Tag (optional)").fill(tag);
      await p.locator(".tray[open]").getByRole("button", { name: "Add expense" }).click();
      await p.locator(".tray[open]").waitFor({ state: "hidden" });
      await p.getByText(text, { exact: true }).waitFor();
    };
    /** What the server has, asked outside the page. */
    const onServer = async () => (await (await ctx.request.get(base + "/api/offline")).json()).expenses;
    const copyStored = () => p.waitForFunction(() => JSON.parse(localStorage.getItem("magkano:snapshot") || "{}").version);

    await step("online: added, synced, nothing left waiting", async () => {
      await p.goto(base, { waitUntil: "networkidle" });
      // Only production registers it by itself.
      await p.evaluate(async () => {
        await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
      });
      await p.waitForFunction(async () => !!(await caches.match("/offline", { ignoreVary: true })), null, { timeout: 60000 });
      await p.reload({ waitUntil: "networkidle" });
      await p.getByRole("button", { name: "Not now" }).click();
      await add("185", "Food", "Lunch", "Siargao trip");
      await p.getByText("Expense added").waitFor();
      assert.equal(await note.count(), 0);
      assert.equal((await onServer()).length, 1);
      await copyStored();
    });

    await step("signal lost with the app open: logged on the phone", async () => {
      await ctx.setOffline(true);
      await add("50", "Transport", "Tricycle", "siargao TRIP");
      await p.getByText("Saved on this phone").waitFor();
      await p.getByText("1 expense will sync").waitFor();
      await p.getByText("Not synced yet").waitFor();
      await p.locator(".topbar .avatar--icon").waitFor();
      assert.match(await total(), /₱235\.00/);
      await p.waitForTimeout(3500);
      await shot("offline-open");
      await p.getByRole("button", { name: "Refresh" }).click();
      await p.waitForTimeout(1000);
      assert.equal(await rows(), 2, "a refresh without internet keeps the page");
    });

    await step("app closed and opened without internet", async () => {
      await p.close();
      p = await ctx.newPage();
      p.setDefaultTimeout(15000);
      watch(p);
      await p.goto(base, { waitUntil: "domcontentloaded" });
      await p.getByText("Tricycle").waitFor();
      await p.getByText("Lunch").waitFor();
      await p.locator(".topbar .avatar--icon").waitFor();
      assert.match(await total(), /₱235\.00/);
      await add("1,000", "Fun", "Surf lesson", "Siargao trip");
      assert.match(await total(), /₱1,235\.00/);
      await p.waitForTimeout(3500);
      await p.evaluate(() => window.scrollTo(0, 0));
      await shot("offline-start");
    });

    await step("tags and months work offline", async () => {
      await p.getByRole("radio", { name: "Tags" }).check();
      await p.getByRole("button", { name: /Siargao trip.*₱1,235\.00/ }).click();
      await p.getByRole("heading", { name: "Siargao trip" }).waitFor();
      await p.getByText("Surf lesson").waitFor();
      assert.equal(await rows(), 3);
      await p.reload({ waitUntil: "domcontentloaded" });
      await p.getByRole("heading", { name: "Siargao trip" }).waitFor();
      await p.getByRole("button", { name: "Back to the month" }).click();
      await p.getByRole("button", { name: "Previous month" }).click();
      await p.getByText(/^Nothing logged in/).waitFor();
      await p.getByRole("button", { name: "Next month" }).click();
      await p.getByText("Surf lesson").waitFor();
    });

    await step("unsynced expenses can be edited and deleted, synced ones can't", async () => {
      await p.getByText("Surf lesson").click();
      await p.getByLabel("Amount in PHP").fill("900");
      await p.getByRole("button", { name: "Save changes" }).click();
      await p.locator(".tray[open]").waitFor({ state: "hidden" });
      assert.match(await total(), /₱1,135\.00/);
      await add("7", "Other", "Mistake");
      await p.getByText("Mistake").click();
      await p.getByRole("button", { name: "Delete expense" }).click();
      await p.getByRole("button", { name: "Delete", exact: true }).click();
      await p.getByText("Expense deleted").waitFor();
      assert.equal(await p.getByText("Mistake").count(), 0);
      await p.getByText("Lunch").click();
      await p.getByText("Connect to the internet to edit this").waitFor();
    });

    await step("other pages say they need internet", async () => {
      await p.goto(base + "/settings", { waitUntil: "domcontentloaded" });
      await p.getByText("This page needs the internet.").waitFor();
      await p.getByRole("link", { name: "Back to your expenses" }).click();
      await p.getByText("Surf lesson").waitFor();
    });

    await step("back online: synced once, on the real page", async () => {
      await ctx.setOffline(false);
      await p.locator(".offline-note").waitFor({ state: "detached" });
      await p.getByText("Not synced yet").first().waitFor({ state: "detached" });
      await p.waitForLoadState("networkidle");
      const saved = await onServer();
      assert.deepEqual(saved.map((e) => [e.note, e.amountCents, e.tag]), [["Surf lesson", 90000, "Siargao trip"], ["Tricycle", 5000, "Siargao trip"], ["Lunch", 18500, "Siargao trip"]]);
      assert.match(await total(), /₱1,135\.00/);
      assert.equal(await rows(), 3);
      await p.getByText("Lunch").click();
      await p.getByLabel("Amount in PHP").fill("200");
      await p.getByRole("button", { name: "Save changes" }).click();
      await p.getByText("Changes saved").waitFor();
      // The message can show a moment before the page's new data.
      await p.locator(".balance__amount", { hasText: "₱1,150.00" }).waitFor({ timeout: 3000 });
    });

    await step("an answer lost on the way doesn't save it twice", async () => {
      let lost = 0;
      await ctx.route("**/api/offline?*", async (r) => {
        if (r.request().method() !== "POST" || lost) return r.fallback();
        lost++;
        await r.fetch(); // the server saves it…
        await r.abort(); // …but the phone never hears
      });
      await add("64", "Groceries", "Water");
      await p.getByText("Saved on this phone").waitFor();
      assert.equal(lost, 1);
      assert.equal((await onServer()).filter((e) => e.note === "Water").length, 1);
      await p.getByRole("button", { name: "Refresh" }).click();
      await p.getByText("Not synced yet").waitFor({ state: "detached" });
      await p.waitForTimeout(1000);
      assert.equal(await p.getByText("Water").count(), 1);
      assert.equal((await onServer()).filter((e) => e.note === "Water").length, 1);
      assert.match(await total(), /₱1,214\.00/);
    });

    await step("the sign-in page clears the phone's copy, not unsent expenses", async () => {
      await p.evaluate(() => localStorage.setItem("magkano:queued:keep", "{}"));
      await p.goto(base + "/signin", { waitUntil: "networkidle" });
      const keys = await p.evaluate(() => Object.keys(localStorage));
      assert.ok(!keys.includes("magkano:snapshot") && keys.includes("magkano:queued:keep"), keys.join());
      await ctx.setOffline(true);
      await p.goto(base, { waitUntil: "domcontentloaded" });
      await p.getByText("Open Magkano once with internet").waitFor();
      await shot("offline-no-copy");
    });
    await step("no page errors", () => assert.deepEqual(errors, []));
  } finally {
    await browser?.close();
    try {
      if (server) process.kill(-server.pid, "SIGTERM");
    } catch {}
  }
})().catch((e) => {
  console.error("FAIL", e);
  process.exit(1);
});
