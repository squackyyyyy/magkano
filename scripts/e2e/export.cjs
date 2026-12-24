// Browser flow for exporting (CSV, Excel, one tag, the image to share, share sheet, no internet) against a throwaway in-memory dev server.
//
//   NODE_PATH=$(npm root -g) node scripts/e2e/export.cjs [output-dir for screenshots and the exported files]
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { chromium, devices } = require("playwright");

const ROOT = path.resolve(__dirname, "../..");
const OUT = process.argv[2];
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
    const ctx = await browser.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined, timezoneId: "Asia/Manila", locale: "en-US" });
    // Stands in for the phone's share sheet: off until a step turns it on.
    await ctx.addInitScript(() => {
      window.canShareFiles = false;
      window.shared = [];
      navigator.canShare = () => window.canShareFiles;
      navigator.share = async ({ files }) => {
        // The real one refuses when it isn't answering a tap.
        if (!navigator.userActivation.isActive) throw new DOMException("no tap", "NotAllowedError");
        if (window.cancelShare) throw new DOMException("cancelled", "AbortError");
        window.shared.push({ name: files[0].name, text: await files[0].text() });
      };
    });
    const p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    const shot = (n) => OUT && p.screenshot({ path: path.join(OUT, n + ".png") });
    const step = async (name, fn) => {
      await fn();
      console.log("PASS " + name);
    };
    const tray = p.locator(".tray[open]");
    const openExport = () => p.getByRole("button", { name: "Export expenses" }).click();
    const download = async (button) => {
      const [d] = await Promise.all([p.waitForEvent("download"), tray.getByRole("button", { name: button }).click()]);
      const file = await d.path();
      if (OUT) fs.copyFileSync(file, path.join(OUT, d.suggestedFilename()));
      return { name: d.suggestedFilename(), bytes: fs.readFileSync(file) };
    };

    await step("nothing to export", async () => {
      await p.goto(base + "/settings", { waitUntil: "networkidle" });
      await openExport();
      await p.getByText("Nothing to export yet.").waitFor();
      await p.getByRole("button", { name: "Close" }).click();
    });
    const save = (id, amount, category, note, tag, occurredOn) => ({ id: `${id}1111111-1111-4111-8111-111111111111`, amount, category, note, tag, occurredOn });
    await ctx.request.post(base + "/api/offline", {
      data: {
        deletes: [],
        saves: [
          save(1, "2300", "bills", "Electricity", "", "2026-11-28"),
          save(2, "950.05", "transport", "Van to General Luna, one way", "Siargao trip", "2026-12-02"),
          save(3, "185", "food", "Halo-halo, 50% off", "Siargao trip", "2026-12-03"),
        ],
      },
    });
    await step("everything as CSV", async () => {
      await openExport();
      await p.getByRole("button", { name: "Export 3 expenses" }).waitFor();
      await p.waitForTimeout(400);
      await shot("export");
      const { name, bytes } = await download("Export 3 expenses");
      assert.match(name, /^magkano-all-\d{4}-\d\d-\d\d\.csv$/);
      assert.equal(bytes.toString("utf8").split("\r\n")[2], '2026-12-02,950.05,Transport,"Van to General Luna, one way",Siargao trip');
      await p.getByText(`Downloaded ${name}`).waitFor();
      await tray.waitFor({ state: "hidden" });
    });
    await step("one tag as Excel", async () => {
      await openExport();
      await p.getByLabel("What to export").selectOption("Siargao trip");
      await p.getByRole("radio", { name: "Excel" }).check();
      const { name, bytes } = await download("Export 2 expenses");
      assert.equal(name, "magkano-siargao-trip.xlsx");
      assert.equal(bytes.subarray(0, 2).toString(), "PK");
    });
    await step("a trip as an image: story and post, transparent and on a photo", async () => {
      await p.goto(base + "/?tag=Siargao+trip", { waitUntil: "networkidle" });
      await p.getByRole("button", { name: "Share to socials" }).click();
      const preview = tray.getByRole("img", { name: /^Magkano ang Siargao trip\? ₱1,135\.05/ });
      await preview.waitFor();
      assert.equal(await p.getByLabel("What to share").inputValue(), "tag:Siargao trip");
      // Size, the corner's opacity, and whether anything is drawn. Polled: the preview changes a moment after the tap.
      const look = () =>
        preview.evaluate((img) => {
          const c = Object.assign(document.createElement("canvas"), { width: img.naturalWidth, height: img.naturalHeight });
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0);
          const { data } = ctx.getImageData(0, 0, c.width, c.height);
          return `${c.width}x${c.height} corner ${data[3]} ${data.some((v, i) => i % 4 === 3 && v === 255) ? "drawn" : "empty"}`;
        });
      const becomes = async (want) => {
        for (let i = 0; i < 40 && (await look()) !== want; i++) await p.waitForTimeout(100);
        assert.equal(await look(), want);
      };
      await becomes("1080x1920 corner 0 drawn");
      await p.waitForTimeout(400);
      await shot("share-story");
      await p.getByText("Post 4:5").click();
      await becomes("1080x1350 corner 0 drawn");
      await p.getByText("Each expense").click();
      await tray.getByRole("img", { name: /Halo-halo, 50% off ₱185\.00/ }).waitFor();
      await p.getByText("Black text").click();
      await tray.locator(".share-preview:not(.share-preview--dark)").waitFor();
      await p.evaluate(() => (window.canShareFiles = true));
      await p.getByRole("button", { name: "Share", exact: true }).click();
      await tray.waitFor({ state: "hidden" });
      assert.deepEqual(await p.evaluate(() => window.shared.map((f) => f.name)), ["magkano-siargao-trip.png"]);

      await p.getByRole("button", { name: "Share to socials" }).click();
      await preview.waitFor();
      const [chooser] = await Promise.all([p.waitForEvent("filechooser"), p.getByText("Your photo", { exact: true }).click()]);
      await chooser.setFiles(path.join(ROOT, "public/icons/apple-touch-icon.png"));
      await becomes("1080x1920 corner 255 drawn");
      await p.waitForTimeout(400);
      await shot("share-photo");
      await p.getByRole("button", { name: "Share", exact: true }).click();
      await tray.waitFor({ state: "hidden" });
      assert.equal(await p.evaluate(() => window.shared[1].name), "magkano-siargao-trip.jpg");
      await p.goto(base + "/settings", { waitUntil: "networkidle" });
    });
    await step("a phone gets the share sheet", async () => {
      await p.evaluate(() => (window.canShareFiles = window.cancelShare = true));
      await openExport();
      await p.getByLabel("What to export").selectOption("November 2026");
      await p.getByRole("button", { name: "Export 1 expense" }).click();
      await p.waitForTimeout(300);
      assert.ok(await tray.isVisible(), "cancelling keeps the sheet open");
      await p.evaluate(() => (window.cancelShare = false));
      await p.getByRole("button", { name: "Export 1 expense" }).click();
      await tray.waitFor({ state: "hidden" });
      const shared = await p.evaluate(() => window.shared);
      assert.equal(shared.length, 1);
      assert.equal(shared[0].name, "magkano-2026-11.csv");
      assert.match(shared[0].text, /Electricity/);
    });
    await step("no internet", async () => {
      await ctx.setOffline(true);
      await openExport();
      await p.getByText(/This needs internet/).waitFor();
      await ctx.setOffline(false);
      await p.getByRole("button", { name: "Try again" }).click();
      await p.getByRole("button", { name: "Export 3 expenses" }).waitFor();
      await p.getByRole("button", { name: "Close" }).click();
    });
    await step("dark theme", async () => {
      await p.getByRole("radio", { name: "Dark" }).check();
      await p.waitForTimeout(4000); // toast gone
      await shot("settings-dark");
      await openExport();
      await p.getByRole("button", { name: "Export 3 expenses" }).waitFor();
      await p.waitForTimeout(400);
      await shot("export-dark");
    });
    // The dev server's own reload tooling throws a bare Event while offline.
    await step("no browser errors", () => assert.deepEqual(errors.filter((e) => e !== "Event"), []));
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
