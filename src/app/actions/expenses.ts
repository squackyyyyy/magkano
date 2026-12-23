"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { expenses } from "@/db/schema";
import { expenseSchema, type ExpenseInput } from "@/lib/validation";
import { requireUser } from "@/server/access";
import { usedSpelling } from "@/server/queries";

export type SaveResult = { ok: true; id: string } | { ok: false; error: string };
export type Result = { ok: true } | { ok: false; error: string };

const STALE = "This expense was deleted. Refresh and try again.";
const TRY_AGAIN = "Something went wrong. Try again.";

/** Add (no id) or edit one of your own expenses. */
export async function saveExpense(input: ExpenseInput): Promise<SaveResult> {
  const user = await requireUser();
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const { id, amount, ...rest } = parsed.data;
  try {
    const tag = rest.tag && ((await usedSpelling(user.id, rest.tag, id)) ?? rest.tag);
    const fields = { ...rest, tag, amountCents: amount };
    const [row] = id
      ? await db
          .update(expenses)
          .set({ ...fields, updatedAt: new Date() })
          .where(and(eq(expenses.id, id), eq(expenses.userId, user.id)))
          .returning({ id: expenses.id })
      : await db.insert(expenses).values({ ...fields, userId: user.id }).returning({ id: expenses.id });
    if (!row) return { ok: false, error: STALE };
    revalidatePath("/");
    return { ok: true, id: row.id };
  } catch (err) {
    console.error(err);
    return { ok: false, error: TRY_AGAIN };
  }
}

/** Delete one of your own expenses. Deleting one that is already gone counts as done. */
export async function deleteExpense(id: string): Promise<Result> {
  const user = await requireUser();
  if (!z.guid().safeParse(id).success) return { ok: false, error: STALE };
  try {
    await db.delete(expenses).where(and(eq(expenses.id, id), eq(expenses.userId, user.id)));
    revalidatePath("/");
    return { ok: true };
  } catch (err) {
    console.error(err);
    return { ok: false, error: TRY_AGAIN };
  }
}
