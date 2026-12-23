import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

export default NextAuth(authConfig).auth;

export const config = {
  // Everything except auth routes, the sign-in/denied pages and static/PWA assets.
  matcher: ["/((?!api/auth|signin|denied|_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|robots.txt|sw.js|offline.html|offline$|.*\\.png$).*)"],
};
