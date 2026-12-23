import Link from "next/link";
import { signOut } from "@/auth";
import { PendingButton } from "@/components/PendingButton";

export default function DeniedPage() {
  return (
    <main className="center-screen">
      <div className="center-screen__inner">
        <h1>This account can’t sign in</h1>
        <p className="help" style={{ fontSize: "var(--text-100)" }}>
          Magkano is invite-only. Ask the person who shared it to invite this Google address, or use the address they invited.
        </p>
        <Link href="/signin" className="btn btn--accent btn--block" style={{ marginTop: "var(--space-400)" }}>
          Try another account
        </Link>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/signin" });
          }}
          style={{ marginTop: "var(--space-200)" }}
        >
          <PendingButton className="btn btn--outline btn--block">Sign out</PendingButton>
        </form>
      </div>
    </main>
  );
}
