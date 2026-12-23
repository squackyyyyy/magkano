import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import { fakeUserEmail } from "@/lib/fake-user";

/** Signed out after this long without opening the app: the middleware renews the session on every visit. */
const THIRTY_DAYS = 60 * 60 * 24 * 30;

/** Edge-safe config (no database access) shared by middleware and the full auth setup. */
export const authConfig = {
  providers: [Google],
  pages: { signIn: "/signin", error: "/denied" },
  session: { strategy: "jwt", maxAge: THIRTY_DAYS },
  jwt: { maxAge: THIRTY_DAYS },
  trustHost: true,
  callbacks: {
    // Edge check only (no database here): is there a session at all? Whether that user still
    // exists and is still allowed in is checked on every request by requireUser (src/server/access.ts).
    authorized({ auth }) {
      if (fakeUserEmail()) return true;
      return !!auth?.user;
    },
  },
} satisfies NextAuthConfig;
