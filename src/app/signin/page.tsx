import { signIn } from "@/auth";
import { ForgetExpenses } from "@/components/ForgetExpenses";
import { GoogleIcon } from "@/components/Icons";
import { PendingButton } from "@/components/PendingButton";

export default function SignInPage() {
  return (
    <main className="center-screen">
      <ForgetExpenses />
      <div className="center-screen__inner">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="app-mark" />
        <h1>Magkano</h1>
        <p className="help" style={{ fontSize: "var(--text-100)" }}>
          Log what you spend, see where it goes.
        </p>
        <form
          style={{ marginTop: "var(--space-400)" }}
          action={async () => {
            "use server";
            // Always ask which account: someone refused with one address must be able to pick another.
            await signIn("google", { redirectTo: "/" }, { prompt: "select_account" });
          }}
        >
          <PendingButton className="btn btn--outline btn--block">
            <GoogleIcon />
            Continue with Google
          </PendingButton>
        </form>
      </div>
    </main>
  );
}
