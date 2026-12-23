import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";
import { handleSignIn, userIdByEmail } from "@/server/sign-in";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    // Anyone with a verified Google address: see handleSignIn. Returning false sends the person to /denied with nothing written.
    signIn({ user, profile }) {
      return handleSignIn({
        email: user.email,
        name: user.name,
        image: user.image,
        emailVerified: profile?.email_verified as boolean | undefined,
      });
    },
    async jwt({ token, user }) {
      // Only at sign-in; signIn has already created/updated the row.
      if (user?.email) {
        const id = await userIdByEmail(user.email);
        if (id) token.uid = id;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.uid) session.user.id = token.uid as string;
      return session;
    },
  },
});
