/** The app is private: only the Google account in OWNER_EMAIL may use it. No OWNER_EMAIL, no access. */
export function isOwnerEmail(email?: string | null, ownerEmail: string | undefined = process.env.OWNER_EMAIL): boolean {
  const target = email?.trim().toLowerCase();
  const owner = ownerEmail?.trim().toLowerCase();
  return !!target && !!owner && target === owner;
}
