"use client";

import { useEffect } from "react";

export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      // Installed: ask the browser not to clear what's stored here (unsent expenses) when space runs low.
      if (window.matchMedia("(display-mode: standalone)").matches) void navigator.storage?.persist?.().catch(() => {});
    }
  }, []);
  return null;
}
