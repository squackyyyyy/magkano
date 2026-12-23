/** Whether Home shows the "install Magkano" card, and which instructions it gives. Pure. */

export type InstallVariant = "prompt" | "ios" | "in-app-ios" | "in-app-android" | "android-menu";
export type OS = "ios" | "android" | null;

/** "Not now" hides the card for this long on that device. */
export const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;
export const DISMISS_KEY = "magkano.dismiss.install";

const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Snapchat|TikTok/;

/** Phone type from the user agent. iPadOS reports a Mac, so touch support tells them apart. */
export function detectDevice(ua: string, maxTouchPoints: number): { os: OS; inApp: boolean } {
  const os: OS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1) ? "ios" : /Android/.test(ua) ? "android" : null;
  return { os, inApp: os !== null && IN_APP.test(ua) };
}

/** The install card's variant, or null for no card (not a phone, installed, or dismissed lately). */
export function pickInstall(i: { os: OS; inApp: boolean; standalone: boolean; canPrompt: boolean; dismissedAt?: number; now: number }): InstallVariant | null {
  if (!i.os || i.standalone) return null;
  if (i.dismissedAt !== undefined && i.now - i.dismissedAt < DISMISS_MS) return null;
  if (i.inApp) return i.os === "ios" ? "in-app-ios" : "in-app-android";
  if (i.os === "ios") return "ios";
  return i.canPrompt ? "prompt" : "android-menu";
}
