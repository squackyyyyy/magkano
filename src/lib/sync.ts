import type { ExpenseItem } from "@/server/queries";
import { currentAccount, findQueued, markSent, putQueued, readQueue, readSnapshot, removeQueued, setLastSynced, writeSnapshot, type Queued } from "./offline";
import { centsToInput } from "./present";
import type { ExpenseInput } from "./validation";

/** "signedOut" also covers another account being signed in now. "offline" also covers a server that doesn't answer in time or answers with an error. */
export type SyncStatus = "online" | "offline" | "signedOut";

/** Says whose expenses these are; the server refuses if someone else is signed in by now. */
const urlFor = (user: string, have?: string) => `/api/offline?${new URLSearchParams({ user, ...(have !== undefined && { have }) })}`;
const ANSWER_MS = 8_000;
const BODY_MS = 60_000;
const BATCH = 20;

/** Resolves once the server has answered; `body` is the rest of the download. */
async function request(url: string, init?: RequestInit): Promise<{ status: "offline" | "signedOut" } | { status: "online"; body: Promise<unknown> }> {
  const abort = new AbortController();
  let timer = setTimeout(() => abort.abort(), ANSWER_MS);
  try {
    const res = await fetch(url, { ...init, cache: "no-store", redirect: "manual", signal: abort.signal });
    clearTimeout(timer);
    // The only redirects are to sign-in and denied. 409: another account is signed in.
    if (res.type === "opaqueredirect" || res.status === 409) return { status: "signedOut" };
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) return { status: "offline" };
    timer = setTimeout(() => abort.abort(), BODY_MS);
    return { status: "online", body: res.json().finally(() => clearTimeout(timer)) };
  } catch {
    clearTimeout(timer);
    return { status: "offline" };
  }
}

const toInput = (q: Queued): ExpenseInput => ({
  id: q.id,
  amount: centsToInput(q.amountCents),
  category: q.category,
  note: q.note,
  tag: q.tag,
  occurredOn: q.occurredOn,
});

type PushResult = { status: SyncStatus; sent: number };
let last: Promise<unknown> = Promise.resolve();

/** Send everything queued. One push at a time; a second one waits and sends what's left. */
export function push(): Promise<PushResult> {
  const run = last.then(pushAll);
  last = run.catch(() => {});
  return run;
}

async function pushAll(): Promise<PushResult> {
  let sent = 0;
  for (;;) {
    const user = currentAccount();
    if (!user) return { status: "signedOut", sent };
    const batch = readQueue()
      .filter((q) => !q.error)
      .slice(0, BATCH)
      .map((q) => ({ ...q, tried: true }));
    if (!batch.length) return { status: "online", sent };
    // Noted before sending: from here on the server may have them, whatever happens to the answer.
    batch.forEach(putQueued);

    const res = await request(urlFor(user), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ saves: batch.filter((q) => !q.deleted).map(toInput), deletes: batch.filter((q) => q.deleted).map((q) => q.id) }),
    });
    if (res.status !== "online") return { status: res.status, sent };
    let refused: Record<string, string>;
    try {
      ({ refused } = (await res.body) as { refused: Record<string, string> });
    } catch {
      return { status: "offline", sent };
    }

    const done: Queued[] = [];
    for (const q of batch) {
      // Edited or deleted while it was on its way: that version is still to be sent.
      if (JSON.stringify(findQueued(q.id)) !== JSON.stringify(q)) continue;
      if (refused[q.id]) putQueued({ ...q, error: refused[q.id] });
      else done.push(q);
    }
    if (done.length) markSent(done);
    done.forEach((q) => removeQueued(q.id));
    sent += done.length;
  }
}

/** Update the offline copy. Resolves once the server has answered; `done` when the copy is stored. */
export async function pull(): Promise<{ status: SyncStatus; done: Promise<void> }> {
  const user = currentAccount();
  if (!user) return { status: "signedOut", done: Promise.resolve() };
  const before = readSnapshot();
  const res = await request(urlFor(user, before?.version ?? ""));
  if (res.status !== "online") return { status: res.status, done: Promise.resolve() };
  const store = async () => {
    const { version, expenses } = (await res.body) as { version: string; expenses?: ExpenseItem[] };
    if (currentAccount() !== user) return;
    // Something was sent meanwhile, so this copy may lack it. The next pull has it.
    if (readSnapshot() !== before && readSnapshot()?.version === "") return;
    if (expenses) writeSnapshot({ user, version, expenses });
    setLastSynced(Date.now());
  };
  return { status: "online", done: store().catch(() => {}) };
}

/** Every expense on the server right now, for an export. */
export async function fetchAll(): Promise<{ status: "online"; expenses: ExpenseItem[] } | { status: "offline" | "signedOut" }> {
  const user = currentAccount();
  if (!user) return { status: "signedOut" };
  const res = await request(urlFor(user));
  if (res.status !== "online") return res;
  try {
    const { expenses } = (await res.body) as { expenses: ExpenseItem[] };
    return { status: "online", expenses };
  } catch {
    return { status: "offline" };
  }
}
