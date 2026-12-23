/** The Google account in OWNER_EMAIL always has access and decides who else does (src/server/invites.ts). */
export function isOwnerEmail(email?: string | null, ownerEmail: string | undefined = process.env.OWNER_EMAIL): boolean {
  const target = email?.trim().toLowerCase();
  const owner = ownerEmail?.trim().toLowerCase();
  return !!target && !!owner && target === owner;
}
