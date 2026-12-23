"use client";

import { useEffect, useRef } from "react";

const THRESHOLD = 70;

/**
 * Pull down from the top of the page to refresh (touch only). Renders nothing: the browser's own
 * overscroll stretch is the only feedback while pulling, and the caller shows skeletons while the
 * refresh runs.
 */
export function PullToRefresh({ onRefresh }: { onRefresh: () => void }) {
  const start = useRef<number | null>(null);
  const pullRef = useRef(0);

  useEffect(() => {
    const down = (e: TouchEvent) => {
      start.current = window.scrollY <= 0 && !document.querySelector("dialog[open]") ? e.touches[0].clientY : null;
    };
    const move = (e: TouchEvent) => {
      if (start.current === null) return;
      const d = Math.max(0, e.touches[0].clientY - start.current);
      pullRef.current = Math.min(d * 0.5, THRESHOLD * 1.4);
    };
    const up = () => {
      if (start.current !== null && pullRef.current >= THRESHOLD) onRefresh();
      start.current = null;
      pullRef.current = 0;
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
    window.addEventListener("touchcancel", up);
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
      window.removeEventListener("touchcancel", up);
    };
  }, [onRefresh]);

  return null;
}
