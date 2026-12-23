"use client";

import { useState, useTransition } from "react";
import { deleteExpense, saveExpense } from "@/app/actions/expenses";
import { CATEGORY_IDS, CATEGORY_LABELS, type CategoryId } from "@/lib/categories";
import { CURRENCY } from "@/lib/currency";
import { currencySymbol, parseAmount } from "@/lib/money";
import { discard, dropSent, enqueue, findQueued, removeQueued } from "@/lib/offline";
import { centsToInput, todayLocal } from "@/lib/present";
import { cleanTag, sameTag, suggestTags } from "@/lib/tags";
import { dateSchema, NOTE_MAX, TAG_MAX } from "@/lib/validation";
import type { ExpenseItem } from "@/server/queries";
import { CategoryIcon } from "./CategoryIcon";
import { DeleteConfirm, FieldError } from "./SheetParts";
import { Spinner } from "./Spinner";

type Props = {
  expense?: ExpenseItem;
  /** Tags in use, most recent first. */
  tags: string[];
  /** The tag a new expense starts with. */
  initialTag?: string;
  /** Try to send what's queued on the phone. Resolves when it's sent, or once it's clear it has to wait. */
  onQueued: () => Promise<void>;
  onSaved: (saved: { id: string; occurredOn: string; tag: string; isNew: boolean }) => void;
  onDeleted: () => void;
  /** New expenses only: the save started. The page hides the sheet and shows a placeholder row. */
  onSaving?: (expense: { id: string; occurredOn: string; tag: string }) => void;
  /** New expenses only: the save failed. The page shows the sheet again, with the error. */
  onFailed?: () => void;
};

type Errors = Partial<Record<"amount" | "category" | "date" | "form", string>>;

const TRY_AGAIN = "Something went wrong. Try again.";
const NEEDS_INTERNET = "Couldn’t reach Magkano. Changing a synced expense needs internet.";

export function ExpenseSheet({ expense, tags, initialTag = "", onQueued, onSaved, onDeleted, onSaving, onFailed }: Props) {
  const editing = !!expense;
  const [amount, setAmount] = useState(expense ? centsToInput(expense.amountCents) : "");
  const [category, setCategory] = useState<CategoryId | null>(expense?.category ?? null);
  const [note, setNote] = useState(expense?.note ?? "");
  const [tag, setTag] = useState(expense?.tag ?? initialTag);
  const [occurredOn, setOccurredOn] = useState(expense?.occurredOn ?? todayLocal());
  const [errors, setErrors] = useState<Errors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const saving = pending && !confirmDelete;

  const clear = (k: keyof Errors) => setErrors((e) => (e[k] || e.form ? { ...e, [k]: undefined, form: undefined } : e));

  // onSubmit (not `action=`) so React doesn't reset the inputs when saving fails.
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const e: Errors = {};
    const a = parseAmount(amount);
    if (!a.ok) e.amount = a.error;
    if (!category) e.category = "Choose a category.";
    if (!dateSchema.safeParse(occurredOn).success) e.date = "Pick a valid date.";
    else if (occurredOn > todayLocal()) e.date = "Pick today or an earlier date.";
    setErrors(e);
    if (!a.ok || !category || Object.keys(e).length) return;
    const id = expense?.id ?? crypto.randomUUID();
    if (!editing) onSaving?.({ id, occurredOn, tag });
    start(async () => {
      try {
        // New expenses go through the phone's queue, so one is never lost to a bad connection.
        // One that's still in the queue is changed there.
        if (!editing || findQueued(id)) {
          const spelling = tags.find((t) => sameTag(t, tag)) ?? cleanTag(tag);
          enqueue({ id, amountCents: a.cents, category, note: note.trim(), tag: spelling, occurredOn });
          await onQueued();
          const refused = findQueued(id)?.error;
          if (!refused) return onSaved({ id, occurredOn, tag, isNew: !editing });
          // The sheet shows the reason; adding again starts over.
          if (!editing) removeQueued(id);
          setErrors({ form: refused });
        } else {
          const r = await saveExpense({ id, amount, category, note, tag, occurredOn });
          if (r.ok) {
            dropSent([id]);
            return onSaved({ id, occurredOn, tag, isNew: false });
          }
          setErrors({ form: r.error });
        }
      } catch {
        setErrors({ form: editing ? NEEDS_INTERNET : TRY_AGAIN });
      }
      if (!editing) onFailed?.();
    });
  };

  const remove = () => {
    if (findQueued(expense!.id)) {
      onDeleted();
      return discard(expense!.id);
    }
    start(async () => {
      try {
        const r = await deleteExpense(expense!.id);
        if (r.ok) {
          dropSent([expense!.id]);
          onDeleted();
        } else setErrors({ form: r.error });
      } catch {
        setErrors({ form: NEEDS_INTERNET });
      }
    });
  };

  const suggestions = suggestTags(tags, tag);

  return (
    <form onSubmit={submit} className="sheet-form" noValidate>
      <fieldset className="sheet-form" disabled={pending}>
        <div className="field">
          <div className="amount">
            <span className="amount__symbol" aria-hidden>
              {currencySymbol(CURRENCY)}
            </span>
            <input
              className="amount__input"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                clear("amount");
              }}
              aria-label={`Amount in ${CURRENCY}`}
              aria-invalid={errors.amount ? true : undefined}
              aria-describedby={errors.amount ? "exp-amount-err" : undefined}
              data-autofocus={editing ? undefined : true}
            />
          </div>
          <FieldError id="exp-amount-err" text={errors.amount} center />
        </div>

        <div className="field">
          <span className="field__label" id="category-label">
            Category
          </span>
          <div className="categories" role="radiogroup" aria-labelledby="category-label" aria-describedby={errors.category ? "exp-category-err" : undefined}>
            {CATEGORY_IDS.map((id) => (
              <label key={id} className="category">
                <input
                  type="radio"
                  name="category"
                  value={id}
                  checked={category === id}
                  onChange={() => {
                    setCategory(id);
                    clear("category");
                  }}
                />
                <CategoryIcon id={id} />
                {CATEGORY_LABELS[id]}
              </label>
            ))}
          </div>
          <FieldError id="exp-category-err" text={errors.category} />
        </div>

        <label className="field">
          <span className="field__label">Note (optional)</span>
          <input className="field__input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} placeholder="Lunch, Grab, load…" />
        </label>

        <div className="field">
          <label className="field__label" htmlFor="exp-tag">
            Tag (optional)
          </label>
          <input
            id="exp-tag"
            className="field__input"
            autoComplete="off"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            maxLength={TAG_MAX}
            placeholder="Siargao trip, birthday…"
          />
          {suggestions.length > 0 && (
            <div className="chips" role="group" aria-label="Your tags">
              {suggestions.map((t) => {
                const picked = sameTag(t, tag);
                return (
                  <button key={t} type="button" className="chip" aria-pressed={picked} onClick={() => setTag(picked ? "" : t)}>
                    {t}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <label className="field">
          <span className="field__label">Date</span>
          <input
            className="field__input"
            type="date"
            value={occurredOn}
            max={todayLocal()}
            onChange={(e) => {
              setOccurredOn(e.target.value);
              clear("date");
            }}
            aria-invalid={errors.date ? true : undefined}
            aria-describedby={errors.date ? "exp-date-err" : undefined}
          />
          <FieldError id="exp-date-err" text={errors.date} />
        </label>
      </fieldset>

      <FieldError text={errors.form} />

      <button type="submit" className={`btn btn--accent btn--block${saving ? " is-pending" : ""}`} disabled={pending} aria-busy={saving}>
        {saving && <Spinner />}
        {saving ? "Saving…" : editing ? "Save changes" : "Add expense"}
      </button>

      {editing && <DeleteConfirm what="expense" open={confirmDelete} setOpen={setConfirmDelete} onDelete={remove} pending={pending} />}
    </form>
  );
}
