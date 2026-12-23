import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import { fakeUserEmail } from "@/lib/fake-user";

const TEN_YEARS = 60 * 60 * 24 * 365 * 10;

/** Edge-safe config (no database access) shared by middleware and the full auth setup. */
export const authConfig = {
  providers: [Google],
  pages: { signIn: "/signin", error: "/denied" },
  session: { strategy: "jwt", maxAge: TEN_YEARS },
  jwt: { maxAge: TEN_YEARS },
  trustHost: true,
  callbacks: {
    // Edge check only (no database here): is there a session at all? Whether that user still
    // exists and is the owner is checked on every request by requireUser (src/server/access.ts).
    authorized({ auth }) {
      if (fakeUserEmail()) return true;
      return !!auth?.user;
    },
  },
} satisfies NextAuthConfig;
