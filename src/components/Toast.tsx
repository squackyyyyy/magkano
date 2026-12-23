"use client";

import { useEffect } from "react";
import { AlertIcon, CheckIcon } from "./Icons";

export type ToastMsg = { text: string; tone: "neutral" | "negative" } | null;

export function Toast({ msg, onDone }: { msg: ToastMsg; onDone: () => void }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onDone, 3200);
    return () => clearTimeout(t);
  }, [msg, onDone]);
  if (!msg) return null;
  return (
    <div className={`toast ${msg.tone === "negative" ? "toast--negative" : ""}`} role="status" aria-live="polite">
      {msg.tone === "negative" ? <AlertIcon /> : <CheckIcon />}
      {msg.text}
    </div>
  );
}
