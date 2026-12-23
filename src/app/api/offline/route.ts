import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { expenses } from "@/db/schema";
import { isOwnerEmail } from "@/lib/owner";
import { expenseSchema } from "@/lib/validation";
import { requireUser, type AppUser } from "@/server/access";
import { expensesVersion, listAllExpenses, usedSpelling } from "@/server/queries";

/**
 * Sync for the phone (src/lib/sync.ts). A plain API rather than server actions, whose ids change
 * with every deploy: a phone that was offline during one must still be able to send its expenses.
 */
const NO_STORE = { headers: { "Cache-Control": "no-store" } };

/**
 * Both requests carry ?user=<id>: whose expenses the phone is showing or sending. Another account may
 * have signed in since (in another tab, say), and must not get them. Versions of the app from before
 * friends could join send no id; only the owner can have one.
 */
function otherAccount(req: Request, user: AppUser): Response | null {
  const asked = new URL(req.url).searchParams.get("user");
  if (asked === null ? isOwnerEmail(user.email) : asked === user.id) return null;
  return Response.json({ error: "Another account is signed in" }, { status: 409, ...NO_STORE });
}

/** GET ?have=<version>: every expense, or only the version when the phone already has that one. */
export async function GET(req: Request) {
  const user = await requireUser();
  const other = otherAccount(req, user);
  if (other) return other;
  const version = await expensesVersion(user.id);
  if (new URL(req.url).searchParams.get("have") === version) return Response.json({ version }, NO_STORE);
  return Response.json({ version, expenses: await listAllExpenses(user.id) }, NO_STORE);
}

const pushSchema = z.object({
  saves: z.array(z.looseObject({ id: z.guid() })).max(100),
  deletes: z.array(z.guid()).max(100),
});

/**
 * Saves and deletes made on the phone. The phone picks each expense's id and sends it again until
 * it hears back, so sending twice must do the same as once. `refused` has a reason per expense
 * that can't be saved; everything else is done.
 */
export async function POST(req: Request) {
  const user = await requireUser();
  const other = otherAccount(req, user);
  if (other) return other;
  const push = pushSchema.safeParse(await req.json().catch(() => null));
  if (!push.success) return Response.json({ error: "Bad request" }, { status: 400 });

  const refused: Record<string, string> = {};
  // One at a time: the order they were added in is the order they're listed in.
  for (const input of push.data.saves) {
    const parsed = expenseSchema.safeParse(input);
    if (!parsed.success) {
      refused[input.id] = parsed.error.issues[0]?.message ?? "Check this expense.";
      continue;
    }
    const { amount, ...rest } = parsed.data;
    const tag = rest.tag && ((await usedSpelling(user.id, rest.tag, input.id)) ?? rest.tag);
    const fields = { ...rest, tag, amountCents: amount };
    const saved = await db
      .insert(expenses)
      .values({ ...fields, id: input.id, userId: user.id })
      .onConflictDoUpdate({ target: expenses.id, set: { ...fields, updatedAt: new Date() }, setWhere: eq(expenses.userId, user.id) })
      .returning({ id: expenses.id });
    if (!saved.length) refused[input.id] = "This expense can’t be saved.";
  }
  if (push.data.deletes.length) await db.delete(expenses).where(and(inArray(expenses.id, push.data.deletes), eq(expenses.userId, user.id)));
  return Response.json({ refused }, NO_STORE);
}
