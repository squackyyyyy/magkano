"use client";

import { useCallback, useEffect, useState } from "react";
import { exportFile, handOver, inScope, monthsIn, type FileType, type Scope } from "@/lib/export";
import { monthLabel } from "@/lib/month";
import { readQueue, tagTotals } from "@/lib/offline";
import { todayLocal } from "@/lib/present";
import { imageContent, shareImage, type ImageContent, type ImageLook } from "@/lib/share-image";
import { fetchAll, push } from "@/lib/sync";
import { sameTag } from "@/lib/tags";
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
      <ExportSheet
        open={open}
        onClose={() => setOpen(false)}
        onDone={(text) => {
          setOpen(false);
          setToast({ text, tone: "neutral" });
        }}
      />
      <Toast msg={toast} onDone={clearToast} />
    </>
  );
}

type FormProps = {
  /** Start with this tag's image. */
  tag?: string;
  onDone: (text: string) => void;
};

export function ExportSheet({ open, onClose, ...form }: FormProps & { open: boolean; onClose: () => void }) {
  return (
    <Tray open={open} onClose={onClose} title="Export expenses">
      <ExportForm {...form} />
    </Tray>
  );
}

type Loaded = { expenses: ExpenseItem[]; unsent: number };

function ExportForm(props: FormProps) {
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
  return <ExportOptions {...loaded} {...props} />;
}

function ExportOptions({ expenses, unsent, tag, onDone }: Loaded & FormProps) {
  const tags = tagTotals(expenses);
  const known = tag && tags.find((t) => sameTag(t.tag, tag));
  // "all", "month:2026-12" or "tag:Siargao trip"
  const [choice, setChoice] = useState(known ? `tag:${known.tag}` : "all");
  const [format, setFormat] = useState<FileType>(tag ? "png" : "csv");
  const [list, setList] = useState<ImageLook["list"]>("categories");
  const [text, setText] = useState<ImageLook["text"]>("white");
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const scope = toScope(choice);
  const count = inScope(expenses, scope).length;

  // Made ahead of the tap: the iPhone opens its share sheet only straight after one.
  useEffect(() => {
    let gone = false;
    setFile(null);
    setFailed(false);
    if (!expenses.length) return;
    const making = format === "png" ? shareImage(expenses, toScope(choice), { list, text }, todayLocal()) : exportFile(expenses, toScope(choice), format, todayLocal());
    making.then(
      (f) => !gone && setFile(f),
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [expenses, choice, format, list, text]);

  const unsentNote = unsent > 0 && (
    <p className="help">{unsent === 1 ? "1 expense on this phone hasn’t" : `${unsent} expenses on this phone haven’t`} been sent yet and won’t be in the {format === "png" ? "image" : "file"}.</p>
  );
  if (!expenses.length) {
    return (
      <div className="sheet-form">
        <p>Nothing to export yet.</p>
        {unsentNote}
      </div>
    );
  }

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
      <SegmentedControl<FileType>
        name="export-format"
        label="File type"
        value={format}
        onChange={setFormat}
        options={[
          { value: "csv", label: "CSV" },
          { value: "xlsx", label: "Excel" },
          { value: "png", label: "Image" },
        ]}
      />
      {format === "png" && (
        <>
          <ImagePreview file={file} dark={text === "white"} alt={describe(imageContent(expenses, scope, list))} />
          <SegmentedControl<ImageLook["list"]>
            name="image-list"
            label="What the image lists"
            value={list}
            onChange={setList}
            options={[
              { value: "categories", label: "Categories" },
              { value: "expenses", label: "Each expense" },
            ]}
          />
          <SegmentedControl<ImageLook["text"]>
            name="image-text"
            label="Text colour"
            value={text}
            onChange={setText}
            options={[
              { value: "white", label: "White text" },
              { value: "black", label: "Black text" },
            ]}
          />
        </>
      )}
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
          if (result !== "cancelled") onDone(result === "shared" ? (format === "png" ? "Image exported" : "Expenses exported") : `Downloaded ${file.name}`);
        }}
      >
        {!file && !failed && <Spinner />}
        <InstallIcon />
        {format === "png" ? "Export image" : `Export ${count} ${count === 1 ? "expense" : "expenses"}`}
      </button>
    </div>
  );
}

/** The image over the squares that stand for "see-through". The last one stays until the next is ready. */
function ImagePreview({ file, dark, alt }: { file: File | null; dark: boolean; alt: string }) {
  const [shown, setShown] = useState<{ url: string; dark: boolean } | null>(null);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setShown({ url, dark });
    return () => URL.revokeObjectURL(url);
  }, [file]); // eslint-disable-line react-hooks/exhaustive-deps -- the squares change with the image, not before it
  return (
    <div className={`image-preview${(shown?.dark ?? dark) ? " image-preview--dark" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- made on this device */}
      {shown && <img src={shown.url} alt={alt} />}
    </div>
  );
}

const describe = (c: ImageContent) => `${c.title.replace("\n", " ")} ${c.total}, ${c.detail}. ${c.lines.map((l) => `${l.label} ${l.amount}`).join(", ")}`;

function toScope(choice: string): Scope {
  if (choice === "all") return "all";
  const value = choice.slice(choice.indexOf(":") + 1);
  return choice.startsWith("month:") ? { month: value } : { tag: value };
}
