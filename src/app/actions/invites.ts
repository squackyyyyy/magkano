"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { invites } from "@/db/schema";
import { isOwnerEmail } from "@/lib/owner";
import { emailSchema } from "@/lib/validation";
import { requireOwner } from "@/server/access";

export type InviteResult = { ok: true; email: string } | { ok: false; error: string };

const TRY_AGAIN = "Something went wrong. Try again.";

/** Let this Google account sign in. Inviting someone twice changes nothing. */
export async function inviteFriend(input: string): Promise<InviteResult> {
  await requireOwner();
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? TRY_AGAIN };
  const email = parsed.data;
  if (isOwnerEmail(email)) return { ok: false, error: "That’s your own address." };
  try {
    await db.insert(invites).values({ email }).onConflictDoNothing();
    revalidatePath("/settings");
    return { ok: true, email };
  } catch (err) {
    console.error(err);
    return { ok: false, error: TRY_AGAIN };
  }
}

/** Takes effect on their next request. Their expenses stay stored, for if they're invited again. */
export async function removeFriend(input: string): Promise<InviteResult> {
  await requireOwner();
  const parsed = emailSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: TRY_AGAIN };
  try {
    await db.delete(invites).where(eq(invites.email, parsed.data));
    revalidatePath("/settings");
    return { ok: true, email: parsed.data };
  } catch (err) {
    console.error(err);
    return { ok: false, error: TRY_AGAIN };
  }
}
