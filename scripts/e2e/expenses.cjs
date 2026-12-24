// Browser flow (add, edit, months, categories, tags, delete) against a throwaway in-memory dev server.
//
//   NODE_PATH=$(npm root -g) node scripts/e2e/expenses.cjs [screenshot-dir]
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
  const port = await freePort();
  const base = `http://localhost:${port}`;
  const server = spawn("npx", ["next", "dev", "-p", String(port)], {
    cwd: ROOT,
    detached: true,
    stdio: "ignore",
    env: { ...process.env, NODE_ENV: "development", DATABASE_URL: "pglite:memory", AUTH_SECRET: "dev-only-secret", E2E_ALLOW_FAKE: "1", E2E_FAKE_USER: ME },
  });
  let browser;
  try {
    for (let i = 0; ; i++) {
      if (await fetch(base + "/signin").then((r) => r.ok, () => false)) break;
      if (i > 60) throw new Error("server did not start");
      await new Promise((r) => setTimeout(r, 1000));
    }
    browser = await chromium.launch();
    // A time zone well ahead of UTC, so "today" must come from the device.
    const ctx = await browser.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined, timezoneId: "Asia/Manila", locale: "en-US" });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const shot = (n) => SHOTS && p.screenshot({ path: path.join(SHOTS, n + ".png") });
    const step = async (name, fn) => {
      await fn();
      console.log("PASS " + name);
    };
    const iso = (daysAgo) => p.evaluate((n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }, daysAgo);
    const total = p.locator(".balance__amount");
    const add = async (amount, category, note, date) => {
      await p.getByRole("button", { name: "Add expense" }).first().click();
      await p.getByLabel("Amount in PHP").fill(amount);
      await p.getByRole("radio", { name: category, exact: true }).check();
      if (note) await p.getByLabel("Note (optional)").fill(note);
      if (date) await p.getByLabel("Date").fill(date);
      await p.locator(".tray[open]").getByRole("button", { name: "Add expense" }).click();
      await p.locator(".tray[open]").waitFor({ state: "hidden" });
      await p.locator(".toast").waitFor();
      await p.locator(".new-item").waitFor({ state: "detached" });
    };

    await step("empty month", async () => {
      await p.goto(base, { waitUntil: "networkidle" });
      await p.getByText("Nothing logged this month").waitFor();
      await shot("empty");
      await p.getByRole("button", { name: "Not now" }).click();
    });
    await step("the form explains what's missing", async () => {
      await p.getByRole("button", { name: "Add expense" }).first().click();
      assert.ok(await p.getByLabel("Amount in PHP").evaluate((e) => e === document.activeElement), "amount focused");
      await p.locator(".tray[open]").getByRole("button", { name: "Add expense" }).click();
      await p.getByText("Enter an amount.").waitFor();
      await p.getByText("Choose a category.").waitFor();
      await p.getByRole("button", { name: "Close" }).click();
    });
    await step("adding updates the list and the total", async () => {
      await add("185", "Food", "Lunch");
      await add("1,250.50", "Groceries", "Weekly groceries");
      await add("64", "Transport", "");
      await p.getByText("₱1,499.50 today").waitFor();
      assert.equal(await p.locator(".list .row").count(), 3);
    });
    const lastMonthDay = await iso(new Date().getDate() + 1);
    await step("an expense in another month says where it went", async () => {
      await add("2,300", "Bills", "Electricity", lastMonthDay);
      await p.getByText(/^Saved to /).waitFor();
      assert.match(await total.innerText(), /₱1,499\.50/);
    });
    await step("month arrows", async () => {
      await p.getByRole("button", { name: "Previous month" }).click();
      await p.getByText("Electricity").waitFor();
      assert.match(await total.innerText(), /₱2,300\.00/);
      await p.reload({ waitUntil: "networkidle" });
      await p.getByText("Electricity").waitFor();
      await p.getByRole("button", { name: "Next month" }).click();
      await p.getByText("Weekly groceries").waitFor();
      assert.ok(await p.getByRole("button", { name: "Next month" }).isDisabled());
      assert.equal(new URL(p.url()).search, "");
    });
    await step("edit", async () => {
      await p.getByText("Lunch").click();
      await p.getByLabel("Amount in PHP").fill("200");
      await p.waitForTimeout(400);
      await shot("edit");
      await p.getByRole("button", { name: "Save changes" }).click();
      await p.getByText("₱1,514.50 today").waitFor();
    });
    await step("categories", async () => {
      await p.waitForTimeout(3500); // toast gone
      await shot("home");
      await p.getByRole("radio", { name: "Categories" }).check();
      await p.getByText("83%").waitFor();
      await p.waitForTimeout(700);
      await shot("categories");
      await p.getByRole("radio", { name: "Expenses" }).check();
    });
    await step("tags add up across months", async () => {
      const save = async (name) => {
        await p.locator(".tray[open]").getByRole("button", { name }).click();
        await p.locator(".tray[open]").waitFor({ state: "hidden" });
      };
      await p.getByRole("radio", { name: "Tags" }).check();
      await p.getByText("No tags yet").waitFor();
      await p.getByRole("radio", { name: "Expenses" }).check();
      // Tag an expense from this month and one from last month.
      await p.getByText("Weekly groceries").click();
      await p.getByLabel("Tag (optional)").fill("Siargao trip");
      await save("Save changes");
      await p.getByText("Groceries · Siargao trip").waitFor();
      await p.getByRole("button", { name: "Previous month" }).click();
      await p.getByText("Electricity").click();
      await p.getByRole("button", { name: "Siargao trip", exact: true }).click();
      assert.equal(await p.getByLabel("Tag (optional)").inputValue(), "Siargao trip");
      await p.getByLabel("Tag (optional)").scrollIntoViewIfNeeded();
      await p.waitForTimeout(400);
      await shot("tag-field");
      await save("Save changes");
      await p.getByText("Bills · Siargao trip").waitFor();
      await p.getByRole("radio", { name: "Tags" }).check();
      await p.getByRole("button", { name: /Siargao trip.*₱3,550\.50/ }).waitFor();
      await p.waitForTimeout(3500);
      await shot("tags");
      await p.getByRole("button", { name: /Siargao trip/ }).click();
      await p.getByText("Weekly groceries").waitFor();
      await p.getByText("Electricity").waitFor();
      assert.match(await total.innerText(), /₱3,550\.50/);
    });
    await step("adding from a tag keeps the tag", async () => {
      await add("950", "Transport", "Van to General Luna");
      await p.getByText("Van to General Luna").waitFor();
      assert.match(await total.innerText(), /₱4,500\.50/);
      await p.waitForTimeout(3500);
      await shot("tag");
      await p.reload({ waitUntil: "networkidle" });
      await p.getByText("Van to General Luna").click();
      await p.getByLabel("Tag (optional)").fill("");
      await p.locator(".tray[open]").getByRole("button", { name: "Save changes" }).click();
      await p.getByText("Changes saved").waitFor();
      await p.getByText("Van to General Luna").waitFor({ state: "detached" });
      assert.match(await total.innerText(), /₱3,550\.50/);
    });
    await step("back from a tag returns to the month it was opened from", async () => {
      await p.getByRole("button", { name: "Back to the month" }).click();
      await p.getByRole("button", { name: "Previous month" }).waitFor();
      assert.match(await total.innerText(), /₱2,300\.00/);
      await p.getByRole("button", { name: "Next month" }).click();
      await p.getByRole("radio", { name: "Expenses" }).check();
      await p.getByText("Van to General Luna").click();
      await p.getByRole("button", { name: "Delete expense" }).click();
      await p.getByRole("button", { name: "Delete", exact: true }).click();
      await p.getByText("₱1,514.50 today").waitFor();
    });
    await step("delete", async () => {
      await p.getByText("Lunch").click();
      await p.getByRole("button", { name: "Delete expense" }).click();
      await p.getByRole("button", { name: "Delete", exact: true }).click();
      await p.getByText("₱1,314.50 today").waitFor();
      assert.equal(await p.getByText("Lunch").count(), 0);
    });
    await step("settings, dark theme", async () => {
      await p.getByRole("link", { name: "Settings" }).click();
      await p.getByText(ME).waitFor();
      await p.getByRole("radio", { name: "Dark" }).check();
      await p.waitForTimeout(700);
      await shot("settings-dark");
      await p.getByRole("link", { name: "Back" }).click();
      await p.getByText("Weekly groceries").waitFor();
      await p.getByRole("button", { name: "Add expense" }).first().click();
      await p.getByRole("radio", { name: "Food", exact: true }).check();
      await p.waitForTimeout(400);
      await shot("add-dark");
    });
    await step("no browser errors", () => assert.deepEqual(errors, []));
  } finally {
    await browser?.close();
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {}
  }
})().catch((e) => {
  console.error("FAIL", e);
  process.exit(1);
});
