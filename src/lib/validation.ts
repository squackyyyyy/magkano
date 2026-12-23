import { z } from "zod";
import { CATEGORY_IDS } from "./categories";
import { parseAmount } from "./money";
import { cleanTag } from "./tags";

function isRealDate(s: string): boolean {
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export const dateSchema = z
  .string({ error: "Pick a valid date." })
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date.")
  .refine(isRealDate, "Pick a valid date.");

/** The latest "today" anywhere on Earth (UTC+14): the server doesn't know the device's time zone. */
const latestToday = () => new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);

export const NOTE_MAX = 200;
export const TAG_MAX = 40;

/** A strict positive amount (parseAmount) → cents. */
const amountSchema = z.string({ error: "Enter an amount." }).transform((s, ctx) => {
  const r = parseAmount(s);
  if (r.ok) return r.cents;
  ctx.addIssue({ code: "custom", message: r.error });
  return z.NEVER;
});

export const expenseSchema = z.object({
  id: z.guid("Something's wrong with this form. Refresh and try again.").optional(),
  amount: amountSchema,
  category: z.enum(CATEGORY_IDS, { error: "Choose a category." }),
  note: z.string({ error: "Check the note." }).trim().max(NOTE_MAX, `Keep the note under ${NOTE_MAX} characters.`),
  tag: z
    .string({ error: "Check the tag." })
    .transform(cleanTag)
    .pipe(z.string().max(TAG_MAX, `Keep the tag under ${TAG_MAX} characters.`)),
  occurredOn: dateSchema.refine((d) => d <= latestToday(), "Pick today or an earlier date."),
});
export type ExpenseInput = z.input<typeof expenseSchema>;

export const emailSchema = z
  .string({ error: "Enter an email address." })
  .trim()
  .toLowerCase()
  .min(1, "Enter an email address.")
  .max(254, "Enter a valid email address.")
  .pipe(z.email("Enter a valid email address."));
