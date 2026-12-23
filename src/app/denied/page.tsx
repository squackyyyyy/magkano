import Link from "next/link";

/** Where Auth.js sends a sign-in that didn't work, or that was cancelled at Google. */
export default function DeniedPage() {
  return (
    <main className="center-screen">
      <div className="center-screen__inner">
        <h1>You’re not signed in</h1>
        <p className="help" style={{ fontSize: "var(--text-100)" }}>
          Signing in with Google was cancelled or didn’t work.
        </p>
        <Link href="/signin" className="btn btn--accent btn--block" style={{ marginTop: "var(--space-400)" }}>
          Try again
        </Link>
      </div>
    </main>
  );
}
