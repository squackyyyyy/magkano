import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { fakeUserEmail } from "@/lib/fake-user";
import { isOwnerEmail } from "@/lib/owner";

export type AppUser = { id: string; email: string; image: string | null };

/**
 * The signed-in person's row, or null with no session / no row. Outside production,
 * E2E_FAKE_USER=<email> with E2E_ALLOW_FAKE=1 stands in for the session.
 * Memoized per request, so a route's gate layout and its page share one lookup.
 */
const currentUser = cache(async function currentUser(): Promise<AppUser | null> {
  const columns = { id: users.id, email: users.email, image: users.image };
  const fake = fakeUserEmail()?.toLowerCase();
  if (fake) {
    // Dev/test only: the fake user exists on first use.
    await db.insert(users).values({ email: fake }).onConflictDoNothing({ target: users.email });
    const [row] = await db.select(columns).from(users).where(eq(users.email, fake));
    return row ?? null;
  }
  const id = (await auth())?.user?.id;
  if (!id) return null;
  const [row] = await db.select(columns).from(users).where(eq(users.id, id));
  return row ?? null;
});

/** Every page and action. Sessions last years, so OWNER_EMAIL is re-checked on each request. */
export async function requireUser(): Promise<AppUser> {
  const u = await currentUser();
  if (!u) redirect("/signin");
  if (!isOwnerEmail(u.email)) redirect("/denied");
  return u;
}
