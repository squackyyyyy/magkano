import { asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { invites, users } from "@/db/schema";
import { isOwnerEmail } from "@/lib/owner";

/** Who may use the app: the owner, and everyone the owner invited. */
export async function mayUseApp(email: string): Promise<boolean> {
  if (isOwnerEmail(email)) return true;
  const [row] = await db.select({ email: invites.email }).from(invites).where(eq(invites.email, email.trim().toLowerCase()));
  return !!row;
}

/** Everyone invited, first invited first. `joined`: they have signed in at least once. */
export async function listInvites(): Promise<Invite[]> {
  const rows = await db
    .select({ email: invites.email, userId: users.id })
    .from(invites)
    .leftJoin(users, eq(users.email, invites.email))
    .orderBy(asc(invites.createdAt), asc(invites.email));
  return rows.map((r) => ({ email: r.email, joined: r.userId !== null }));
}

export type Invite = { email: string; joined: boolean };
