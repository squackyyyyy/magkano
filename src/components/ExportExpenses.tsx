"use client";

import { useCallback, useEffect, useState } from "react";
import { exportFile, handOver, inScope, monthsIn, type ExportFormat, type Scope } from "@/lib/export";
import { monthLabel } from "@/lib/month";
import { readQueue, tagTotals } from "@/lib/offline";
import { todayLocal } from "@/lib/present";
import { fetchAll, push } from "@/lib/sync";
import type { ExpenseItem } from "@/server/queries";
import { InstallIcon } from "./Icons";
import { SegmentedControl } from "./SegmentedControl";
import { FieldError } from "./SheetParts";
import { Bone } from "./Skeleton";
import { Spinner } from "./Spinner";
import { Toast, type ToastMsg } from "./Toast";
import { Tray } from "./Tray";

/** The export button in Settings, with its sheet. */
export function ExportExpenses() {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<ToastMsg>(null);
  const clearToast = useCallback(() => setToast(null), []);
  return (
    <>
      <button type="button" className="btn btn--outline btn--block" onClick={() => setOpen(true)}>
        <InstallIcon />
        Export expenses
      </button>
      <Tray open={open} onClose={() => setOpen(false)} title="Export expenses">
        <ExportForm
          onDone={(text) => {
            setOpen(false);
            setToast({ text, tone: "neutral" });
          }}
        />
      </Tray>
      <Toast msg={toast} onDone={clearToast} />
    </>
  );
}

type Loaded = { expenses: ExpenseItem[]; unsent: number };

function ExportForm({ onDone }: { onDone: (text: string) => void }) {
  const [loaded, setLoaded] = useState<Loaded | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let gone = false;
    setLoaded(null);
    void (async () => {
      // Expenses still waiting on this phone go first, so they're in the export too.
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
        <FieldError text="Couldn’t load your expenses. Exporting needs internet." center />
        <button type="button" className="btn btn--secondary btn--block" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      </div>
    );
  }
  return <ExportOptions {...loaded} onDone={onDone} />;
}

function ExportOptions({ expenses, unsent, onDone }: Loaded & { onDone: (text: string) => void }) {
  // "all", "month:2026-12" or "tag:Siargao trip"
  const [choice, setChoice] = useState("all");
  const [format, setFormat] = useState<ExportFormat>("csv");
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const scope = toScope(choice);
  const count = inScope(expenses, scope).length;

  // Made ahead of the tap: the iPhone opens its share sheet only straight after one.
  useEffect(() => {
    let gone = false;
    setFile(null);
    setFailed(false);
    exportFile(expenses, toScope(choice), format, todayLocal()).then(
      (f) => !gone && setFile(f),
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [expenses, choice, format]);

  const unsentNote = unsent > 0 && (
    <p className="help">{unsent === 1 ? "1 expense on this phone hasn’t" : `${unsent} expenses on this phone haven’t`} been sent yet and won’t be in the file.</p>
  );
  if (!expenses.length) {
    return (
      <div className="sheet-form">
        <p>Nothing to export yet.</p>
        {unsentNote}
      </div>
    );
  }

  const tags = tagTotals(expenses);
  return (
    <div className="sheet-form">
      <label className="field">
        <span className="field__label">What to export</span>
        <select className="field__input" value={choice} onChange={(e) => setChoice(e.target.value)}>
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
      <SegmentedControl<ExportFormat>
        name="export-format"
        label="File type"
        value={format}
        onChange={setFormat}
        options={[
          { value: "csv", label: "CSV" },
          { value: "xlsx", label: "Excel" },
        ]}
      />
      {unsentNote}
      {failed && <FieldError text="Couldn’t make the file. Check your internet, then choose the file type again." />}
      <button
        type="button"
        className={`btn btn--accent btn--block${!file && !failed ? " is-pending" : ""}`}
        disabled={!file}
        aria-busy={!file && !failed}
        onClick={async () => {
          if (!file) return;
          const result = await handOver(file);
          if (result !== "cancelled") onDone(result === "shared" ? "Expenses exported" : `Downloaded ${file.name}`);
        }}
      >
        {!file && !failed && <Spinner />}
        <InstallIcon />
        Export {count} {count === 1 ? "expense" : "expenses"}
      </button>
    </div>
  );
}

function toScope(choice: string): Scope {
  if (choice === "all") return "all";
  const value = choice.slice(choice.indexOf(":") + 1);
  return choice.startsWith("month:") ? { month: value } : { tag: value };
}
