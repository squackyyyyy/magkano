"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CloseIcon } from "./Icons";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Keep the content mounted while closed (a sheet hidden mid-save keeps what was typed). */
  keepContent?: boolean;
  children: ReactNode;
};

/** Spectrum-style bottom tray built on <dialog> (focus trap, Esc, inert background for free). */
export function Tray({ open, onClose, title, keepContent = false, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ startY: number; dy: number } | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // showModal() focuses the close button; a sheet's main field asks for focus with data-autofocus
      // (React's autoFocus runs too early, while the dialog is still hidden).
      d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { startY: e.clientY, dy: 0 };
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current || !ref.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.startY);
    ref.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const onPointerUp = () => {
    const d = ref.current;
    if (!drag.current || !d) return;
    const dismiss = drag.current.dy > 100;
    drag.current = null;
    d.style.transition = "transform 200ms cubic-bezier(0.45,0,0.4,1)";
    d.style.transform = dismiss ? "translateY(100%)" : "";
    setTimeout(() => {
      d.style.transition = "";
      d.style.transform = "";
      if (dismiss) onClose();
    }, 200);
  };

  return (
    <dialog
      ref={ref}
      className="tray"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Click on the backdrop (the dialog element itself, outside its content box) closes it.
        if (e.target !== ref.current) return;
        const r = ref.current.getBoundingClientRect();
        if (e.clientY < r.top) onClose();
      }}
    >
      <div className="tray__handle" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} />
      <div className="tray__header">
        <h2 className="tray__title">{title}</h2>
        <button type="button" className="action-btn" onClick={onClose} aria-label="Close">
          <CloseIcon />
        </button>
      </div>
      <div className="tray__body">{open || keepContent ? children : null}</div>
    </dialog>
  );
}
