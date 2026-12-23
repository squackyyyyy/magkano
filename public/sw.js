// Magkano service worker: hashed static assets, and Home without internet.
// Never caches auth, the API, server actions or any page with expenses in it, so totals are always
// fresh. Home opens with the stored /offline page, a loading skeleton with no data of its own, while the
// real one loads. When that fails, /offline shows the copy the app keeps on the phone (src/lib/offline.ts). Other pages get offline.html.
const CACHE = "magkano-v5";
// The /offline page with every file it needs, replaced as a whole after a deploy.
// Rename it when this file needs something new from that page.
const HOME_CACHE = "magkano-offline-home-2";
const HOME = "/offline";
// In the address when the real page is wanted, not the skeleton (src/lib/opening.ts).
const LIVE = "live";
const FALLBACK = "/offline.html";
const PRECACHE = [FALLBACK, "/icons/icon-192.png"];
// On a connection that hangs, show the phone's copy after this long.
const PAGE_MS = 6000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(PRECACHE))
      .then(() => updateHome().catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== HOME_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Store the current /offline page. The page goes in last, so a stored page always has its files. */
async function updateHome() {
  const cache = await caches.open(HOME_CACHE);
  const res = await fetch(HOME, { cache: "no-cache" });
  if (!res.ok || res.redirected) return;
  const html = await res.clone().text();
  const stored = await cache.match(HOME, { ignoreVary: true });
  if (stored && (await stored.text()) === html) return;

  const files = [...new Set([...html.matchAll(/\/_next\/static\/[^"'\\\s<>)]+/g)].map((m) => m[0].replaceAll("&amp;", "&")))];
  await Promise.all(
    files.map(async (url) => {
      const hit = await caches.match(url);
      const file = hit || (await fetch(url));
      if (!file.ok) throw new Error(`${url}: ${file.status}`);
      await cache.put(url, file);
    }),
  );
  await cache.put(HOME, res);
  const keep = new Set([HOME, ...files]);
  for (const req of await cache.keys()) {
    const { pathname, search } = new URL(req.url);
    if (!keep.has(pathname + search)) await cache.delete(req);
  }
}

async function openHome(event, live) {
  const home = await caches.match(HOME, { ignoreVary: true });
  // Opening the app: the skeleton now, from the phone. It loads this address again, with LIVE.
  if (home && !live) return home;
  try {
    const load = fetch(event.request);
    // Only the wait for an answer is limited; a page that has started to arrive may take its time.
    const res = await (home ? Promise.race([load, new Promise((_, no) => setTimeout(no, PAGE_MS))]) : load);
    if (res.ok) event.waitUntil(updateHome().catch(() => {}));
    return res;
  } catch {
    return home || caches.match(FALLBACK);
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    event.respondWith(url.pathname === "/" ? openHome(event, url.searchParams.has(LIVE)) : fetch(req).catch(() => caches.match(FALLBACK)));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
