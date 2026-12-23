import { and, count, desc, eq, gte, lt, max, min, ne, sql, type SQL } from "drizzle-orm";
import { db } from "@/db/client";
import { expenses } from "@/db/schema";

/** One person's matching expenses; newest date first, then newest added first. */
const select = (userId: string, ...where: SQL[]) =>
  db
    .select({
      id: expenses.id,
      amountCents: expenses.amountCents,
      category: expenses.category,
      note: expenses.note,
      tag: expenses.tag,
      occurredOn: expenses.occurredOn,
    })
    .from(expenses)
    .where(and(eq(expenses.userId, userId), ...where))
    .orderBy(desc(expenses.occurredOn), desc(expenses.createdAt), desc(expenses.id));

const hasTag = (tag: string) => sql`lower(${expenses.tag}) = lower(${tag})`;

/** Expenses with from <= date < before. */
export async function listExpenses(userId: string, { from, before }: { from: string; before: string }) {
  return select(userId, gte(expenses.occurredOn, from), lt(expenses.occurredOn, before));
}

/** Everything, for the copy the phone keeps for offline use. */
export async function listAllExpenses(userId: string) {
  return select(userId);
}

/** Changes whenever any of the person's expenses is added, edited or deleted. */
export async function expensesVersion(userId: string): Promise<string> {
  const [row] = await db
    .select({ n: count(), last: sql<string | null>`${max(expenses.updatedAt)}::text` })
    .from(expenses)
    .where(eq(expenses.userId, userId));
  return `${row.n}:${row.last ?? ""}`;
}

/** Every expense with this tag, whatever the month. */
export async function listTagExpenses(userId: string, tag: string) {
  return select(userId, hasTag(tag));
}

/** Every tag in use with its all-time total, most recently added to first. */
export async function listTags(userId: string) {
  return db
    .select({
      tag: expenses.tag,
      cents: sql`sum(${expenses.amountCents})`.mapWith(Number),
      first: sql<string>`${min(expenses.occurredOn)}`,
      last: sql<string>`${max(expenses.occurredOn)}`,
    })
    .from(expenses)
    .where(and(eq(expenses.userId, userId), ne(expenses.tag, "")))
    .groupBy(expenses.tag)
    .orderBy(desc(max(expenses.createdAt)), expenses.tag);
}

/** How this tag is already written on the person's other expenses, so one trip never splits in two. */
export async function usedSpelling(userId: string, tag: string, exceptId?: string): Promise<string | undefined> {
  const [row] = await db
    .select({ tag: expenses.tag })
    .from(expenses)
    .where(and(eq(expenses.userId, userId), hasTag(tag), exceptId ? ne(expenses.id, exceptId) : undefined))
    .orderBy(desc(expenses.createdAt))
    .limit(1);
  return row?.tag;
}

export type ExpenseItem = Awaited<ReturnType<typeof listExpenses>>[number];
export type TagTotal = Awaited<ReturnType<typeof listTags>>[number];
