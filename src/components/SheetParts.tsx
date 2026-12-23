"use client";

import { AlertIcon, DeleteIcon } from "./Icons";
import { Spinner } from "./Spinner";

/** Small pieces shared by the sheets. */

export function FieldError({ id, text, center }: { id?: string; text?: string; center?: boolean }) {
  if (!text) return null;
  return (
    <span id={id} className="help help--error" role="alert" style={center ? { justifyContent: "center" } : undefined}>
      <AlertIcon />
      {text}
    </span>
  );
}

export function DeleteConfirm({
  what,
  open,
  setOpen,
  onDelete,
  pending,
}: {
  what: string;
  open: boolean;
  setOpen: (v: boolean) => void;
  onDelete: () => void;
  pending: boolean;
}) {
  if (!open) {
    return (
      <button type="button" className="btn btn--negative-outline btn--block" onClick={() => setOpen(true)} disabled={pending}>
        <DeleteIcon />
        Delete {what}
      </button>
    );
  }
  return (
    <div className="confirm" role="group" aria-label={`Delete this ${what}?`}>
      <p className="help" style={{ textAlign: "center" }}>
        Delete this {what}? This can’t be undone.
      </p>
      <div className="confirm__actions">
        <button type="button" className="btn btn--secondary" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </button>
        <button type="button" className={`btn btn--negative${pending ? " is-pending" : ""}`} onClick={onDelete} disabled={pending} aria-busy={pending}>
          {pending && <Spinner />}
          {pending ? "Deleting…" : "Delete"}
        </button>
      </div>
    </div>
  );
}
