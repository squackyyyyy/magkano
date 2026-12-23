import Link from "next/link";
import { signOut } from "@/auth";
import { isOwnerEmail } from "@/lib/owner";
import { requireUser } from "@/server/access";
import { listInvites } from "@/server/invites";
import { SetAccount } from "@/components/SetAccount";
import { Friends } from "@/components/Friends";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ExportExpenses } from "@/components/ExportExpenses";
import { BackIcon, SignOutIcon } from "@/components/Icons";
import { PendingButton } from "@/components/PendingButton";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const me = await requireUser();
  const isOwner = isOwnerEmail(me.email);
  const invites = isOwner ? await listInvites() : null;
  return (
    <div className="shell">
      <SetAccount id={me.id} isOwner={isOwner} />
      <header className="topbar">
        <Link href="/" className="action-btn" aria-label="Back" style={{ marginLeft: -10 }}>
          <BackIcon />
        </Link>
        <span className="topbar__title">Settings</span>
      </header>

      <section className="settings-group">
        <h2 className="settings-group__title">Appearance</h2>
        <div className="card">
          <ThemeToggle />
        </div>
      </section>

      {invites && (
        <section className="settings-group">
          <h2 className="settings-group__title">Friends</h2>
          <Friends invites={invites} />
        </section>
      )}

      <section className="settings-group">
        <h2 className="settings-group__title">Your data</h2>
        <div className="card">
          <p className="help">Save your expenses as a CSV or Excel file.</p>
          <ExportExpenses />
        </div>
      </section>

      <section className="settings-group">
        <h2 className="settings-group__title">Account</h2>
        <div className="card">
          <p>
            Signed in as <strong>{me.email}</strong>
          </p>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/signin" });
            }}
          >
            <PendingButton className="btn btn--outline btn--block">
              <SignOutIcon />
              Sign out
            </PendingButton>
          </form>
        </div>
      </section>
    </div>
  );
}
