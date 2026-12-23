import { requireUser } from "@/server/access";

/** Session gate before the loading skeleton streams, so sign-in/denied redirects are real redirects. The page re-checks. */
export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return children;
}
