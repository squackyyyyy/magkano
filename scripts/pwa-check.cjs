const { chromium } = require("playwright");
(async () => {
  const base = process.env.BASE_URL || "http://localhost:3000";
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage();
  let ok = true; const check = (name, cond) => { console.log((cond ? "PASS " : "FAIL ") + name); ok = ok && cond; };
  await p.goto(base + "/signin", { waitUntil: "networkidle" });
  const href = await p.getAttribute('link[rel="manifest"]', "href").catch(() => null);
  check("manifest linked", !!href);
  const m = href ? await (await p.request.get(base + href)).json().catch(() => null) : null;
  check("manifest standalone + icons", !!m && m.display === "standalone" && m.icons?.some(i => i.sizes === "512x512") && m.icons?.some(i => i.purpose === "maskable") && !!m.start_url);
  const sw = await p.evaluate(async () => { if (!navigator.serviceWorker) return false; const r = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 8000))]); return !!r?.active; });
  check("service worker active", sw);
  await p.reload({ waitUntil: "networkidle" });
  await ctx.setOffline(true);
  await p.goto(base + "/", { waitUntil: "domcontentloaded" }).catch(() => null);
  const txt = await p.textContent("body").catch(() => "");
  check("offline page shown", /offline/i.test(txt || ""));
  await b.close(); process.exit(ok ? 0 : 1);
})();
