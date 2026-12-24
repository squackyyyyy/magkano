"use client";

import { useCallback, useEffect, useState } from "react";
import { exportFile, handOver, inScope, type ExportFormat } from "@/lib/export";
import { todayLocal } from "@/lib/present";
import type { ExpenseItem } from "@/server/queries";
import { ScopeSelect, toScope, UnsentNote, WithExpenses } from "./ExportParts";
import { InstallIcon } from "./Icons";
import { SegmentedControl } from "./SegmentedControl";
import { FieldError } from "./SheetParts";
import { Spinner } from "./Spinner";
import { Toast, type ToastMsg } from "./Toast";
import { Tray } from "./Tray";

/** The export button in Settings, with its sheet. */
export function ExportExpenses() {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<ToastMsg>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const done = (text: string) => {
    setOpen(false);
    setToast({ text, tone: "neutral" });
  };
  return (
    <>
      <button type="button" className="btn btn--outline btn--block" onClick={() => setOpen(true)}>
        <InstallIcon />
        Export expenses
      </button>
      <Tray open={open} onClose={() => setOpen(false)} title="Export expenses">
        <WithExpenses>{(expenses, unsent) => <ExportOptions expenses={expenses} unsent={unsent} onDone={done} />}</WithExpenses>
      </Tray>
      <Toast msg={toast} onDone={clearToast} />
    </>
  );
}

function ExportOptions({ expenses, unsent, onDone }: { expenses: ExpenseItem[]; unsent: number; onDone: (text: string) => void }) {
  const [choice, setChoice] = useState("all");
  const [format, setFormat] = useState<ExportFormat>("csv");
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const count = inScope(expenses, toScope(choice)).length;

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

  if (!expenses.length) {
    return (
      <div className="sheet-form">
        <p>Nothing to export yet.</p>
        <UnsentNote unsent={unsent} where="file" />
      </div>
    );
  }
  return (
    <div className="sheet-form">
      <ScopeSelect label="What to export" expenses={expenses} value={choice} onChange={setChoice} />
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
      <UnsentNote unsent={unsent} where="file" />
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
