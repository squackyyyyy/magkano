"use client";

import { useState, useTransition } from "react";
import { inviteFriend, removeFriend } from "@/app/actions/invites";
import type { Invite } from "@/server/invites";
import { FieldError } from "./SheetParts";
import { Spinner } from "./Spinner";

const TRY_AGAIN = "Something went wrong. Check your connection and try again.";

/** Settings, owner only: who else can sign in. */
export function Friends({ invites }: { invites: Invite[] }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  /** What's under way: "invite", or the address being removed. */
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (what: string, action: () => ReturnType<typeof inviteFriend>, done: (email: string) => void) => {
    setBusy(what);
    setError(undefined);
    setMessage("");
    start(async () => {
      try {
        const r = await action();
        if (r.ok) done(r.email);
        else setError(r.error);
      } catch {
        setError(TRY_AGAIN);
      }
    });
  };

  const invite = (ev: React.FormEvent) => {
    ev.preventDefault();
    run("invite", () => inviteFriend(email), (added) => {
      setEmail("");
      setMessage(`${added} can sign in now. Send them the link to Magkano.`);
    });
  };
  const remove = (address: string) =>
    run(address, () => removeFriend(address), (removed) => {
      setConfirming(null);
      setMessage(`${removed} can’t sign in any more.`);
    });

  const shareLink = async () => {
    const url = window.location.origin;
    setError(undefined);
    try {
      if (typeof navigator.share === "function") await navigator.share({ title: "Magkano", url });
      else {
        await navigator.clipboard.writeText(url);
        setMessage("Link copied");
      }
    } catch (err) {
      // AbortError: they closed the share sheet.
      if ((err as Error).name !== "AbortError") setMessage(`Copy this link: ${url}`);
    }
  };

  return (
    <div className="card">
      <p className="help">Friends sign in with their own Google account. Everyone sees only their own expenses.</p>
      {invites.length > 0 && (
        <ul className="friends">
          {invites.map((f) => (
            <li key={f.email} className="friends__item">
              <span className="row__main">
                <span className="friends__email">{f.email}</span>
                <span className="row__meta">{f.joined ? "Joined" : "Hasn’t signed in yet"}</span>
              </span>
              {confirming === f.email ? (
                <div className="confirm friends__confirm" role="group" aria-label={`Remove ${f.email}?`}>
                  <p className="help">They won’t be able to sign in. Their expenses are kept in case you invite them again.</p>
                  <div className="confirm__actions">
                    <button type="button" className="btn btn--secondary" onClick={() => setConfirming(null)} disabled={pending}>
                      Cancel
                    </button>
                    <button type="button" className="btn btn--negative" onClick={() => remove(f.email)} disabled={pending} aria-busy={pending && busy === f.email}>
                      {pending && busy === f.email && <Spinner />}
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" className="btn btn--secondary btn--s" aria-label={`Remove ${f.email}`} onClick={() => setConfirming(f.email)} disabled={pending}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={invite} className="sheet-form" noValidate>
        <div className="field">
          <label className="field__label" htmlFor="friend-email">
            Friend’s Google email
          </label>
          <input
            id="friend-email"
            className="field__input"
            type="email"
            inputMode="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@gmail.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(undefined);
            }}
            aria-invalid={!!error}
            aria-describedby={error ? "friend-error" : undefined}
            disabled={pending}
          />
          <FieldError id="friend-error" text={error} />
        </div>
        <button type="submit" className="btn btn--accent btn--block" disabled={pending} aria-busy={pending && busy === "invite"}>
          {pending && busy === "invite" && <Spinner />}
          Invite
        </button>
      </form>
      <p className="help friends__message" role="status">
        {message}
      </p>
      {invites.length > 0 && (
        <button type="button" className="btn btn--outline btn--block" onClick={shareLink}>
          Send the link to Magkano
        </button>
      )}
    </div>
  );
}
