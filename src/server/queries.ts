import { and, desc, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db/client";
import { expenses } from "@/db/schema";

/** One person's expenses with from <= date < before; newest date first, then newest added first. */
export async function listExpenses(userId: string, { from, before }: { from: string; before: string }) {
  return db
    .select({
      id: expenses.id,
      amountCents: expenses.amountCents,
      category: expenses.category,
      note: expenses.note,
      occurredOn: expenses.occurredOn,
    })
    .from(expenses)
    .where(and(eq(expenses.userId, userId), gte(expenses.occurredOn, from), lt(expenses.occurredOn, before)))
    .orderBy(desc(expenses.occurredOn), desc(expenses.createdAt), desc(expenses.id));
}

export type ExpenseItem = Awaited<ReturnType<typeof listExpenses>>[number];
