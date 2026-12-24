"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { handOver, onPhone } from "@/lib/export";
import { tagTotals } from "@/lib/offline";
import { todayLocal } from "@/lib/present";
import { imageContent, shareImage, shrink, type ImageContent, type ImageLook } from "@/lib/share-image";
import { sameTag } from "@/lib/tags";
import type { ExpenseItem } from "@/server/queries";
import { ScopeSelect, toScope, UnsentNote, WithExpenses } from "./ExportParts";
import { InstallIcon, IosShareIcon } from "./Icons";
import { SegmentedControl } from "./SegmentedControl";
import { FieldError } from "./SheetParts";
import { Spinner } from "./Spinner";
import { Toast, type ToastMsg } from "./Toast";
import { Tray } from "./Tray";

/** The share button, with its sheet: in Settings, and on a tag's screen, where it starts with that tag. */
export function ShareToSocials({ tag, className, disabled }: { tag?: string; className: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<ToastMsg>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const done = (text: string) => {
    setOpen(false);
    setToast({ text, tone: "neutral" });
  };
  return (
    <>
      <button type="button" className={`btn ${className}`} disabled={disabled} onClick={() => setOpen(true)}>
        <IosShareIcon />
        Share to socials
      </button>
      <Tray open={open} onClose={() => setOpen(false)} title="Share to socials">
        <WithExpenses>{(expenses, unsent) => <ShareOptions expenses={expenses} unsent={unsent} tag={tag} onDone={done} />}</WithExpenses>
      </Tray>
      <Toast msg={toast} onDone={clearToast} />
    </>
  );
}

type Behind = "nothing" | "photo";

function ShareOptions({ expenses, unsent, tag, onDone }: { expenses: ExpenseItem[]; unsent: number; tag?: string; onDone: (text: string) => void }) {
  const [choice, setChoice] = useState(() => {
    const known = tag && tagTotals(expenses).find((t) => sameTag(t.tag, tag));
    return known ? `tag:${known.tag}` : "all";
  });
  const [size, setSize] = useState<ImageLook["size"]>("story");
  const [list, setList] = useState<ImageLook["list"]>("categories");
  const [text, setText] = useState<ImageLook["text"]>("white");
  const [behind, setBehind] = useState<Behind>("nothing");
  const [picked, setPicked] = useState<HTMLCanvasElement | null>(null);
  const [badPhoto, setBadPhoto] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const photo = behind === "photo" ? picked : null;

  // Made ahead of the tap: the iPhone opens its share sheet only straight after one.
  useEffect(() => {
    if (!expenses.length) return;
    let gone = false;
    setFile(null);
    setFailed(false);
    shareImage(expenses, toScope(choice), { size, list, text, photo }, todayLocal()).then(
      (f) => !gone && setFile(f),
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [expenses, choice, size, list, text, photo]);

  /** The photo stays on the phone: it's only drawn into the image. */
  const takePhoto = async (chosen: File | undefined) => {
    if (!chosen) return;
    setBadPhoto(false);
    const url = URL.createObjectURL(chosen);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
      setPicked(shrink(img));
      setBehind("photo");
    } catch {
      setBadPhoto(true);
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  if (!expenses.length) {
    return (
      <div className="sheet-form">
        <p>Nothing to share yet.</p>
        <UnsentNote unsent={unsent} where="image" />
      </div>
    );
  }
  const phone = onPhone();
  return (
    <div className="sheet-form share-form">
      <ScopeSelect label="What to share" expenses={expenses} value={choice} onChange={setChoice} />
      <div className="share-preview-box">
        <ImagePreview file={file} dark={text === "white"} alt={describe(imageContent(expenses, toScope(choice), list))} />
        {photo && (
          <button type="button" className="btn btn--secondary btn--s" aria-label="Change photo" onClick={() => picker.current?.click()}>
            Change
          </button>
        )}
      </div>
      <SegmentedControl<ImageLook["size"]>
        name="share-size"
        label="Size"
        value={size}
        onChange={setSize}
        options={[
          { value: "story", label: "Story 9:16" },
          { value: "post", label: "Post 4:5" },
        ]}
      />
      <SegmentedControl<Behind>
        name="share-behind"
        label="Background"
        value={behind}
        onChange={(b) => (b === "photo" && !picked ? picker.current?.click() : setBehind(b))}
        options={[
          { value: "nothing", label: "Transparent" },
          { value: "photo", label: "Your photo" },
        ]}
      />
      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        aria-label="Photo"
        onChange={(e) => {
          void takePhoto(e.target.files?.[0]);
          e.target.value = ""; // so the same photo can be picked again
        }}
      />
      <SegmentedControl<ImageLook["list"]>
        name="share-list"
        label="What the image lists"
        value={list}
        onChange={setList}
        options={[
          { value: "categories", label: "Categories" },
          { value: "expenses", label: "Each expense" },
        ]}
      />
      <SegmentedControl<ImageLook["text"]>
        name="share-text"
        label="Text color"
        value={text}
        onChange={setText}
        options={[
          { value: "white", label: "White text" },
          { value: "black", label: "Black text" },
        ]}
      />
      <p className="help share-form__hint">
        {photo ? (phone ? "Tap Share, then pick Instagram or Facebook." : "Download it, then post it on Instagram or Facebook.") : "Save it, then add it to your story as a sticker."}
      </p>
      <UnsentNote unsent={unsent} where="image" />
      {badPhoto && <FieldError text="Couldn’t open that photo. Try another one." />}
      {failed && <FieldError text="Couldn’t make the image. Check your internet, then choose a size again." />}
      <button
        type="button"
        className={`btn btn--accent btn--block${!file && !failed ? " is-pending" : ""}`}
        disabled={!file}
        aria-busy={!file && !failed}
        onClick={async () => {
          if (!file) return;
          const result = await handOver(file);
          if (result !== "cancelled") onDone(result === "shared" ? "Image shared" : `Downloaded ${file.name}`);
        }}
      >
        {!file && !failed && <Spinner />}
        {phone ? <IosShareIcon /> : <InstallIcon />}
        {phone ? "Share" : "Download image"}
      </button>
    </div>
  );
}

/** The image over the squares that stand for "transparent". The last one stays until the next is ready. */
function ImagePreview({ file, dark, alt }: { file: File | null; dark: boolean; alt: string }) {
  const [shown, setShown] = useState<{ url: string; dark: boolean } | null>(null);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setShown({ url, dark });
    return () => URL.revokeObjectURL(url);
  }, [file]); // eslint-disable-line react-hooks/exhaustive-deps -- the squares change with the image, not before it
  if (!shown) return null;
  // eslint-disable-next-line @next/next/no-img-element -- made on this device
  return <img className={`share-preview${shown.dark ? " share-preview--dark" : ""}`} src={shown.url} alt={alt} />;
}

const describe = (c: ImageContent) => `${c.title.replace("\n", " ")} ${c.total}, ${c.detail}. ${c.lines.map((l) => `${l.label} ${l.amount}`).join(", ")}`;
