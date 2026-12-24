import Link from "next/link";
import { signOut } from "@/auth";
import { requireUser } from "@/server/access";
import { SetAccount } from "@/components/SetAccount";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ExportExpenses } from "@/components/ExportExpenses";
import { ShareToSocials } from "@/components/ShareToSocials";
import { BackIcon, SignOutIcon } from "@/components/Icons";
import { PendingButton } from "@/components/PendingButton";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const me = await requireUser();
  return (
    <div className="shell">
      <SetAccount id={me.id} />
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

      <section className="settings-group">
        <h2 className="settings-group__title">Your data</h2>
        <div className="card">
          <p className="help">Save your expenses as a CSV or Excel file.</p>
          <ExportExpenses />
          <p className="help">Turn them into an image for a story or a post.</p>
          <ShareToSocials className="btn--outline btn--block" />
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
