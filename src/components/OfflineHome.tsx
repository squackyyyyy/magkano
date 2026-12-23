"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { isMonth } from "@/lib/month";
import { readSnapshot, subscribe, tagTotals } from "@/lib/offline";
import { isOpening, liveUrl } from "@/lib/opening";
import { todayLocal } from "@/lib/present";
import { cleanTag, sameTag } from "@/lib/tags";
import { ExpensesView } from "./ExpensesView";
import { HomeSkeletonPage } from "./Skeleton";

/** Home from the phone's own copy, for the same addresses as the real one (src/app/(home)/page.tsx). */
export function OfflineHome() {
  const params = useSearchParams();
  const snapshot = useSyncExternalStore(subscribe, readSnapshot, () => null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const tags = useMemo(() => tagTotals(snapshot?.expenses ?? []), [snapshot]);

  if (!mounted || isOpening()) return <HomeSkeletonPage />;
  if (!snapshot) return <NoCopy />;
  const asked = cleanTag(params.get("tag") ?? "");
  const tag = asked ? (tags.find((t) => sameTag(t.tag, asked))?.tag ?? asked) : null;
  const month = params.get("month");
  return <ExpensesView offlineCopy expenses={snapshot.expenses} tags={tags} month={isMonth(month) ? month : null} tag={tag} image={null} serverToday={todayLocal()} />;
}

function NoCopy() {
  return (
    <main className="center-screen">
      <div className="center-screen__inner">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="app-mark" />
        <h1>You’re offline</h1>
        <p className="help" style={{ fontSize: "var(--text-100)" }}>
          Open Magkano once with internet and sign in. After that it works offline too.
        </p>
        <button type="button" className="btn btn--accent btn--block" style={{ marginTop: "var(--space-400)" }} onClick={() => window.location.replace(liveUrl("/"))}>
          Try again
        </button>
      </div>
    </main>
  );
}
