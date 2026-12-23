"use client";

import { useSyncExternalStore } from "react";
import { INSTALL_CHANGE, installSnapshot, promptInstall } from "@/lib/install-capture";

const subscribe = (l: () => void) => {
  window.addEventListener(INSTALL_CHANGE, l);
  return () => window.removeEventListener(INSTALL_CHANGE, l);
};
// Stable values for useSyncExternalStore: one string per state.
const read = () => {
  const s = installSnapshot(window);
  return `${s.canPrompt ? 1 : 0}${s.installed ? 1 : 0}`;
};

/** The install prompt caught in <head> (src/lib/install-capture.ts), and whether they installed this visit. */
export function useInstallPrompt(): { canPrompt: boolean; installed: boolean; prompt: () => Promise<boolean> } {
  const v = useSyncExternalStore(subscribe, read, () => "00");
  return { canPrompt: v[0] === "1", installed: v[1] === "1", prompt: () => promptInstall(window) };
}
