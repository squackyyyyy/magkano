"use client";

import { useFormStatus } from "react-dom";
import { Spinner } from "./Spinner";

/**
 * Submit button for server-action forms (sign in, sign out, join). While the form is
 * submitting it shows a spinner in place of its icon and can't be pressed again.
 */
export function PendingButton({ className, children }: { className: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`${className}${pending ? " is-pending" : ""}`} disabled={pending} aria-busy={pending}>
      {pending && <Spinner />}
      {children}
    </button>
  );
}
