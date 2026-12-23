"use client";

import { useSyncExternalStore } from "react";
import { LOCALE } from "@/lib/money";
import { lastSynced, subscribe } from "@/lib/offline";
import { todayLocal } from "@/lib/present";
import { OfflineIcon } from "./Icons";

/** "3:40 PM" today, otherwise "Dec 23, 3:40 PM". */
function timeText(at: number): string {
  const d = new Date(at);
  const day = todayLocal(d) === todayLocal() ? {} : ({ month: "short", day: "numeric" } as const);
  return d.toLocaleString(LOCALE, { ...day, hour: "numeric", minute: "2-digit" });
}

/** One line under the top bar while offline, or while expenses are waiting to be sent. */
export function OfflineNote({ offline, waiting }: { offline: boolean; waiting: number }) {
  const synced = useSyncExternalStore(subscribe, lastSynced, () => 0);
  if (!offline && !waiting) return null;
  const count = `${waiting} ${waiting === 1 ? "expense" : "expenses"}`;
  return (
    <p className="offline-note" role="status">
      <OfflineIcon />
      <span>
        {!offline
          ? `${count} waiting to sync.`
          : waiting
            ? `You’re offline. ${count} will sync when you’re back online.`
            : `You’re offline.${synced ? ` Showing your expenses as of ${timeText(synced)}.` : ""}`}
      </span>
    </p>
  );
}
