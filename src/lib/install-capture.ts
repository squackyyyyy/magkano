/**
 * Android's install prompt (`beforeinstallprompt`) often fires before React has loaded, so it is
 * caught by INSTALL_BOOTSTRAP, an inline script in <head>, and kept on window.__magkanoInstall.
 * Every change dispatches "magkano-install-change" so Home can re-read installSnapshot().
 */
export const INSTALL_CHANGE = "magkano-install-change";

export const INSTALL_BOOTSTRAP = `(function(){
  var s = window.__magkanoInstall = { event: null, installed: false };
  function changed(){ try { window.dispatchEvent(new window.Event("${INSTALL_CHANGE}")); } catch (e) {} }
  window.addEventListener("beforeinstallprompt", function(e){ e.preventDefault(); s.event = e; changed(); });
  window.addEventListener("appinstalled", function(){ s.event = null; s.installed = true; changed(); });
})();`;

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
export type InstallState = { event: InstallEvent | null; installed: boolean };

const stateOf = (win: object): InstallState | undefined => (win as { __magkanoInstall?: InstallState }).__magkanoInstall;

export function installSnapshot(win: object): { canPrompt: boolean; installed: boolean } {
  const s = stateOf(win);
  return { canPrompt: !!s?.event, installed: !!s?.installed };
}

/** Opens the phone's install prompt (usable once). True if they installed. */
export async function promptInstall(win: Window): Promise<boolean> {
  const s = stateOf(win);
  const e = s?.event;
  if (!s || !e) return false;
  s.event = null;
  await e.prompt();
  const accepted = (await e.userChoice).outcome === "accepted";
  if (accepted) s.installed = true;
  win.dispatchEvent(new Event(INSTALL_CHANGE));
  return accepted;
}
