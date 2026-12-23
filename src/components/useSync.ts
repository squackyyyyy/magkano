"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createLiveRefresher } from "@/lib/live-refresh";
import { dropSent, readOverlay } from "@/lib/offline";
import { liveUrl } from "@/lib/opening";
import { pull, push } from "@/lib/sync";

const POLL_MS = 30_000;
/** The offline page swaps itself for the real one at most this often, in case pages keep failing to load while the API answers. */
const RELOAD_GAP_MS = 60_000;
const RELOADED = "magkano:reloaded-at";

/** Leave the offline page for the real one. */
function loadRealPage(asked: boolean) {
  const last = Number(sessionStorage.getItem(RELOADED) ?? 0);
  if (!asked && Date.now() - last < RELOAD_GAP_MS) return;
  sessionStorage.setItem(RELOADED, String(Date.now()));
  window.location.replace(liveUrl(window.location.pathname === "/" ? `/${window.location.search}` : "/"));
}

type Why = "start" | "asked" | "auto";

/**
 * Keeps the phone and the server in step: sends queued expenses, updates the phone's offline copy
 * and re-fetches the page's data. Runs when the page opens, every 30s while visible, and on return
 * to the app or the network. The page's data is only re-fetched once the server has answered:
 * Next replaces the whole page, open sheet included, when a refresh can't reach it.
 */
export function useSync({ offlineCopy, sheetOpen }: { offlineCopy: boolean; sheetOpen: () => boolean }) {
  const router = useRouter();
  const [offline, setOffline] = useState(offlineCopy);
  const offlineNow = useRef(offline);
  offlineNow.current = offline;
  const isSheetOpen = useRef(sheetOpen);
  isSheetOpen.current = sheetOpen;

  const [running, setRunning] = useState(0);
  const [reloading, startReload] = useTransition();
  /** Sent expenses the re-fetch now under way will bring. */
  const arriving = useRef<string[]>([]);

  const sync = useCallback(
    async (why: Why) => {
      setRunning((n) => n + 1);
      try {
        const pushed = await push();
        const { status } = pushed.status === "online" ? await pull() : pushed;
        setOffline(status === "offline");
        if (status === "offline") return;
        if (offlineCopy) {
          // Signed out: the real page leads to sign-in. An open sheet is left alone until it's closed.
          if (why === "asked" || !isSheetOpen.current()) loadRealPage(why === "asked");
          return;
        }
        // The page has only just loaded.
        if (why === "start" && status === "online" && !pushed.sent) return;
        arriving.current.push(...readOverlay().filter((e) => e.sent).map((e) => e.id));
        startReload(() => router.refresh());
      } finally {
        setRunning((n) => n - 1);
      }
    },
    [router, offlineCopy],
  );
  useEffect(() => {
    if (!reloading && arriving.current.length) dropSent(arriving.current.splice(0));
  }, [reloading]);

  const refresh = useCallback(() => void sync("asked"), [sync]);
  const refreshing = running > 0 || reloading;
  // A pull-to-refresh swaps the content for skeletons until the fresh data lands.
  const [pulled, setPulled] = useState(false);
  const pullRefresh = useCallback(() => {
    setPulled(true);
    refresh();
  }, [refresh]);
  useEffect(() => {
    if (!refreshing) setPulled(false);
  }, [refreshing]);

  useEffect(() => {
    void sync("start");
    return createLiveRefresher({
      refresh: () => void sync("auto"),
      intervalMs: POLL_MS,
      minGapMs: 2_000,
      doc: document,
      win: window,
      isPaused: () => isSheetOpen.current(),
    });
  }, [sync]);

  /** After queueing an expense. While offline it doesn't hold the person up. */
  const sendQueued = useCallback(async () => {
    if (offlineNow.current || !navigator.onLine) {
      setOffline(true);
      void sync("auto");
      return;
    }
    const { status } = await push();
    setOffline(status === "offline");
    // Bring the page up to date behind the finished save.
    if (status !== "offline") void sync("auto");
  }, [sync]);

  /** After an edit or delete. */
  const updateCopy = useCallback(async () => {
    if ((await push()).status === "online") await pull();
  }, []);

  return { refresh, refreshing, pullRefresh, pulledRefreshing: pulled, offline, sendQueued, updateCopy };
}
