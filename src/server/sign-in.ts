import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { mayUseApp } from "./invites";

export type GoogleSignIn = { email?: string | null; name?: string | null; image?: string | null; emailVerified?: boolean };

/**
 * The whole sign-in gate (the Auth.js signIn callback delegates here). True lets the owner or an
 * invited friend in, and by then their users row exists. False changes nothing in the database.
 */
export async function handleSignIn(input: GoogleSignIn): Promise<boolean> {
  const email = input.email?.trim().toLowerCase();
  if (!email || input.emailVerified !== true || !(await mayUseApp(email))) return false;
  const profile = { name: input.name ?? null, image: input.image ?? null };
  await db.insert(users).values({ email, ...profile }).onConflictDoUpdate({ target: users.email, set: profile });
  return true;
}

export async function userIdByEmail(email: string): Promise<string | null> {
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, email.trim().toLowerCase()));
  return row?.id ?? null;
}
