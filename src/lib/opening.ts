/**
 * Opening the app shows the loading skeleton at once, from the phone: the service worker answers /
 * with the stored /offline page (public/sw.js), whose OPENING_SCRIPT then loads the real page while
 * the skeleton stays on screen. LIVE in the address tells the service worker to ask the server, so
 * the skeleton can never load itself again. It is removed from the address as soon as that page starts.
 */
export const LIVE = "live"; // also in public/sw.js

/** In <head>, before Next reads the address. */
export const LIVE_BOOTSTRAP = `(function(){
  var u = new URL(location.href);
  if (u.pathname !== "/" || !u.searchParams.has("${LIVE}")) return;
  window.__magkanoLive = true;
  u.searchParams.delete("${LIVE}");
  history.replaceState(history.state, "", u.pathname + u.search + u.hash);
})();`;

/** On the /offline page. Waits for the skeleton to be painted; the timer covers a page that isn't visible. */
export const OPENING_SCRIPT = `(function(){
  if (location.pathname !== "/" || window.__magkanoLive) return;
  window.__magkanoOpening = true;
  var gone = false;
  function go(){
    if (gone) return;
    gone = true;
    var u = new URL(location.href);
    u.searchParams.set("${LIVE}", "1");
    location.replace(u.pathname + u.search);
  }
  requestAnimationFrame(function(){ requestAnimationFrame(go); });
  setTimeout(go, 300);
})();`;

/** Is this page only the skeleton, with the real page on its way? */
export const isOpening = () => !!(window as { __magkanoOpening?: boolean }).__magkanoOpening;

/** A Home address that skips the skeleton: the current screen stays until the next one is ready. */
export function liveUrl(url: string): string {
  const u = new URL(url, "http://home");
  u.searchParams.set(LIVE, "1");
  return u.pathname + u.search;
}
