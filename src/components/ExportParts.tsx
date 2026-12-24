"use client";

import { useEffect, useState, type ReactNode } from "react";
import { monthsIn, type Scope } from "@/lib/export";
import { monthLabel } from "@/lib/month";
import { readQueue, tagTotals } from "@/lib/offline";
import { push, fetchAll } from "@/lib/sync";
import type { ExpenseItem } from "@/server/queries";
import { FieldError } from "./SheetParts";
import { Bone } from "./Skeleton";

/** What the export and share sheets have in common. */

/** Loads every expense, then shows `children` with them. `unsent` still wait on this phone. */
export function WithExpenses({ children }: { children: (expenses: ExpenseItem[], unsent: number) => ReactNode }) {
  const [loaded, setLoaded] = useState<{ expenses: ExpenseItem[]; unsent: number } | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let gone = false;
    setLoaded(null);
    void (async () => {
      // Expenses still waiting on this phone go first, so they're included too.
      await push();
      const res = await fetchAll();
      if (gone) return;
      if (res.status === "online") setLoaded({ expenses: res.expenses, unsent: readQueue().filter((q) => !q.deleted).length });
      else if (res.status === "signedOut") window.location.assign("/signin");
      else setLoaded("failed");
    })();
    return () => {
      gone = true;
    };
  }, [attempt]);

  if (!loaded) {
    return (
      <div className="sheet-form" role="status" aria-label="Loading your expenses">
        <Bone h={44} />
        <Bone h={44} shape="pill" />
        <Bone h={44} shape="pill" />
      </div>
    );
  }
  if (loaded === "failed") {
    return (
      <div className="sheet-form">
        <FieldError text="Couldn’t load your expenses. This needs internet." center />
        <button type="button" className="btn btn--secondary btn--block" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      </div>
    );
  }
  return children(loaded.expenses, loaded.unsent);
}

/** Everything, one month or one tag. The value is "all", "month:2026-12" or "tag:Siargao trip" (see `toScope`). */
export function ScopeSelect({ label, expenses, value, onChange }: { label: string; expenses: ExpenseItem[]; value: string; onChange: (value: string) => void }) {
  const tags = tagTotals(expenses);
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      <select className="field__input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="all">All expenses</option>
        <optgroup label="Month">
          {monthsIn(expenses).map((m) => (
            <option key={m} value={`month:${m}`}>
              {monthLabel(m)}
            </option>
          ))}
        </optgroup>
        {tags.length > 0 && (
          <optgroup label="Tag">
            {tags.map((t) => (
              <option key={t.tag} value={`tag:${t.tag}`}>
                {t.tag}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </label>
  );
}

export function toScope(choice: string): Scope {
  if (choice === "all") return "all";
  const value = choice.slice(choice.indexOf(":") + 1);
  return choice.startsWith("month:") ? { month: value } : { tag: value };
}

export function UnsentNote({ unsent, where }: { unsent: number; where: string }) {
  if (!unsent) return null;
  return (
    <p className="help">
      {unsent === 1 ? "1 expense on this phone hasn’t" : `${unsent} expenses on this phone haven’t`} been sent yet and won’t be in the {where}.
    </p>
  );
}
