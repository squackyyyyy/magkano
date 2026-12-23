"use client";

import { useEffect, useState } from "react";
import { DISMISS_KEY, detectDevice, pickInstall, type InstallVariant } from "@/lib/reminders";
import { InstallIcon, IosShareIcon } from "./Icons";
import { useInstallPrompt } from "./InstallPrompt";

const INSTALL_LINE: Record<Exclude<InstallVariant, "prompt">, string> = {
  ios: "Tap Share, then Add to Home Screen",
  "in-app-ios": "Open this page in Safari to install",
  "in-app-android": "Open this page in Chrome to install",
  "android-menu": "Use your browser’s menu, then Install app or Add to Home screen",
};

function readDismissed(): number | undefined {
  try {
    const v = Number(localStorage.getItem(DISMISS_KEY));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  } catch {
    return undefined;
  }
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Card at the top of Home on phones: install Magkano. Nothing until mounted. */
export function HomeReminder() {
  const { canPrompt, installed, prompt } = useInstallPrompt();
  const [mounted, setMounted] = useState(false);
  const [hiddenAt, setHiddenAt] = useState<number>();
  useEffect(() => setMounted(true), []);

  if (!mounted) return null;
  const variant = pickInstall({
    ...detectDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0),
    // Installed during this visit counts as installed: the tab itself is still a browser tab.
    standalone: isStandalone() || installed,
    canPrompt,
    dismissedAt: hiddenAt ?? readDismissed(),
    now: Date.now(),
  });
  if (!variant) return null;

  const dismiss = () => {
    const now = Date.now();
    try {
      localStorage.setItem(DISMISS_KEY, String(now));
    } catch {
      // Private browsing: it still hides for this visit.
    }
    setHiddenAt(now);
  };

  return (
    <div className="reminders">
      <section className="card reminder" aria-label="Install Magkano">
        <span className="reminder__icon" aria-hidden>
          <InstallIcon />
        </span>
        <div className="reminder__main">
          <p className="reminder__text">Install Magkano for quicker access</p>
          {variant !== "prompt" && (
            <p className="help reminder__how">
              {INSTALL_LINE[variant]}
              {variant === "ios" && <IosShareIcon className="reminder__share" aria-label="Share" />}
            </p>
          )}
          <div className="reminder__actions">
            <button type="button" className="btn btn--secondary btn--s" onClick={dismiss}>
              Not now
            </button>
            {variant === "prompt" && (
              <button type="button" className="btn btn--accent btn--s" onClick={() => void prompt()}>
                Install
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
