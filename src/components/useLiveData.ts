"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createLiveRefresher } from "@/lib/live-refresh";

const POLL_MS = 30_000;

/** Re-fetches server data every 30s while visible and on return to the app. */
export function useLiveData(isPaused: () => boolean) {
  const router = useRouter();
  const [refreshing, start] = useTransition();
  const paused = useRef(isPaused);
  paused.current = isPaused;

  const refresh = useCallback(() => start(() => router.refresh()), [router]);
  // A pull-to-refresh swaps the content for skeletons until the fresh data lands.
  const [pulled, setPulled] = useState(false);
  const pullRefresh = useCallback(() => {
    setPulled(true);
    refresh();
  }, [refresh]);
  useEffect(() => {
    if (!refreshing) setPulled(false);
  }, [refreshing]);

  useEffect(
    () =>
      createLiveRefresher({
        refresh,
        intervalMs: POLL_MS,
        minGapMs: 2_000,
        doc: document,
        win: window,
        isPaused: () => paused.current(),
      }),
    [refresh],
  );

  return { refresh, refreshing, pullRefresh, pulledRefreshing: pulled };
}
