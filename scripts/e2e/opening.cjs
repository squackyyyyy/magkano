// Browser flow for opening the app on a slow connection: the loading skeleton shows at once, then the
// real page. Runs a throwaway in-memory dev server behind a proxy that holds Home back.
//
//   NODE_PATH=$(npm root -g) node scripts/e2e/opening.cjs [screenshot-dir]
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const { chromium, devices } = require("playwright");

const ROOT = path.resolve(__dirname, "../..");
const SHOTS = process.argv[2];
const SLOW_MS = 3000;

const freePort = () =>
  new Promise((res) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
  });

(async () => {
  const port = await freePort();
  const server = spawn("npx", ["next", "dev", "-p", String(port)], {
    cwd: ROOT,
    detached: true,
    stdio: "ignore",
    env: { ...process.env, NODE_ENV: "development", DATABASE_URL: "pglite:memory", AUTH_SECRET: "dev-only-secret", E2E_ALLOW_FAKE: "1", E2E_FAKE_USER: "me@example.test" },
  });
  let delay = 0;
  let homeLoads = 0;
  const proxy = http.createServer((req, res) => {
    const home = /^\/(\?|$)/.test(req.url) && (req.headers.accept ?? "").includes("text/html");
    if (home) homeLoads++;
    setTimeout(
      () => {
        const up = http.request({ port, path: req.url, method: req.method, headers: req.headers }, (r) => {
          res.writeHead(r.statusCode, r.headers);
          r.pipe(res);
        });
        up.on("error", () => res.destroy());
        req.pipe(up);
      },
      home ? delay : 0,
    );
  });
  // The dev server's own socket.
  proxy.on("upgrade", (req, socket) => {
    const up = net.connect(port, "localhost", () => {
      up.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n")}\r\n\r\n`);
      up.pipe(socket).pipe(up);
    });
    up.on("error", () => socket.destroy());
    socket.on("error", () => up.destroy());
  });
  await new Promise((r) => proxy.listen(0, "127.0.0.1", r));
  const base = `http://localhost:${proxy.address().port}`;
  let browser;
  try {
    for (let i = 0; ; i++) {
      if (await fetch(base + "/signin").then((r) => r.ok, () => false)) break;
      if (i > 60) throw new Error("server did not start");
      await new Promise((r) => setTimeout(r, 1000));
    }
    browser = await chromium.launch();
    const ctx = await browser.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined, timezoneId: "Asia/Manila", locale: "en-US" });
    const errors = [];
    const newPage = async () => {
      const p = await ctx.newPage();
      p.setDefaultTimeout(15000);
      p.on("pageerror", (e) => errors.push(String(e)));
      return p;
    };
    const step = async (name, fn) => {
      await fn();
      console.log("PASS " + name);
    };
    let p = await newPage();
    const shot = (n) => SHOTS && p.screenshot({ path: path.join(SHOTS, n + ".png") });
    /**
     * Closes the app and opens it on a slow connection. What's on screen meanwhile is reported by the
     * page itself and by screen frames: Playwright's own calls wait while the next page is loading.
     */
    const open = async (url, name) => {
      await p.close();
      p = await newPage();
      homeLoads = 0;
      let painted;
      let started;
      const seen = new Promise((res) =>
        p.on("console", (m) => {
          if (m.text() === "skeleton painted") painted ??= Date.now() - started;
          if (m.text() === "skeleton still there") res(true);
        }),
      );
      await p.addInitScript(() => {
        const up = () => document.querySelector('[aria-label="Loading your expenses"]')?.checkVisibility();
        new PerformanceObserver(() => up() && console.log("skeleton painted")).observe({ type: "paint", buffered: true });
        setTimeout(() => up() && console.log("skeleton still there"), 1500);
      });
      const cdp = await ctx.newCDPSession(p);
      let frame;
      cdp.on("Page.screencastFrame", ({ data, sessionId }) => {
        frame = data;
        cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
      });
      await cdp.send("Page.startScreencast", { format: "png" });
      started = Date.now();
      p.goto(base + url).catch(() => {}); // replaced by the real page on the way
      const stayed = await Promise.race([seen, new Promise((r) => setTimeout(() => r(false), SLOW_MS + 2000))]);
      if (SHOTS && name && frame) fs.writeFileSync(path.join(SHOTS, name + ".png"), Buffer.from(frame, "base64"));
      await cdp.send("Page.stopScreencast");
      console.log(`  skeleton after ${painted} ms, server answers after ${delay} ms`);
      assert.ok(painted < 1500, `skeleton took ${painted} ms`);
      assert.ok(stayed, "still there while the server is busy");
    };

    await step("set up: one expense, service worker ready", async () => {
      await p.goto(base, { waitUntil: "networkidle" });
      await p.getByRole("button", { name: "Not now" }).click();
      await p.getByRole("button", { name: "Add expense" }).first().click();
      await p.getByLabel("Amount in PHP").fill("185");
      await p.getByRole("radio", { name: "Food", exact: true }).check();
      await p.getByLabel("Note (optional)").fill("Lunch");
      await p.locator(".tray[open]").getByRole("button", { name: "Add expense" }).click();
      await p.getByText("Expense added").waitFor();
      // Only production registers it by itself.
      await p.evaluate(async () => {
        await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
      });
      await p.waitForFunction(async () => !!(await caches.match("/offline", { ignoreVary: true })), null, { timeout: 60000 });
      await p.waitForTimeout(1000);
      delay = SLOW_MS;
    });

    for (const scheme of ["light", "dark"])
      await step(`${scheme}: skeleton at once, then the real page, loaded once`, async () => {
        await p.evaluate((t) => localStorage.setItem("theme", t), scheme);
        await open("/", `opening-${scheme}`);
        await p.getByText("Lunch").waitFor();
        assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), scheme);
        assert.equal(await p.locator(".offline-note").count(), 0, "the real page, not the phone's copy");
        assert.equal(new URL(p.url()).search, "", "nothing left in the address");
        assert.equal(homeLoads, 1);
        await shot(`opened-${scheme}`);
      });

    await step("a month's address is kept", async () => {
      await open("/?month=2026-01");
      await p.getByRole("heading", { name: "January 2026" }).waitFor();
      assert.equal(new URL(p.url()).search, "?month=2026-01");
    });

    await step("a server that hangs: the phone's copy", async () => {
      delay = 20000;
      await open("/");
      await p.getByText("Lunch").waitFor();
      await p.locator(".topbar .avatar--icon").waitFor();
    });
    await step("no page errors", () => assert.deepEqual(errors, []));
  } finally {
    await browser?.close();
    proxy.close();
    proxy.closeAllConnections();
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {}
  }
})().catch((e) => {
  console.error("FAIL", e);
  process.exit(1);
});
