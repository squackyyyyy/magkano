import type { ExpenseItem, TagTotal } from "@/server/queries";

/**
 * What the phone keeps for offline use, in localStorage: expenses not yet on the server (one key
 * each, so two tabs never overwrite each other's), and a copy of every expense as of the last sync.
 */

/** An expense waiting to be sent. */
export type Queued = ExpenseItem & {
  /** When it was added, for the order. */
  at: number;
  /** Sent at least once: it may be on the server even though no answer came back. */
  tried?: boolean;
  /** Deleted here after such a try: the server has to delete it too. */
  deleted?: boolean;
  /** Why the server refused it. It waits for an edit. */
  error?: string;
};
/** What the page shows on top of the server's expenses: queued ones, and `sent` ones the page hasn't loaded yet. */
export type Overlaid = Queued & { sent?: boolean };
/** `version` is the server's; "" when sent expenses were added to the copy since. */
export type Snapshot = { version: string; expenses: ExpenseItem[] };

const QUEUED = "magkano:queued:";
const SNAPSHOT = "magkano:snapshot";
const SYNCED_AT = "magkano:synced-at";

const listeners = new Set<() => void>();
let sent: Overlaid[] = [];
// Parsed values, kept until something changes (useSyncExternalStore needs stable results).
let cache: { queue?: Queued[]; overlay?: Overlaid[]; snapshot?: Snapshot | null } = {};

function changed(snapshotToo = false) {
  // The copy can be large: re-parsed only when it was written.
  cache = snapshotToo ? {} : { snapshot: cache.snapshot };
  listeners.forEach((l) => l());
}

const onStorage = () => changed(true); // another tab

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", onStorage);
  };
}

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null; // damaged, or storage is blocked
  }
}

/** Oldest first. */
export function readQueue(): Queued[] {
  if (cache.queue) return cache.queue;
  const queue: Queued[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      const q = key?.startsWith(QUEUED) ? read<Queued>(key) : null;
      if (q) queue.push(q);
    }
  } catch {
    // Storage is blocked: nothing is queued.
  }
  return (cache.queue = queue.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)));
}

export const findQueued = (id: string) => readQueue().find((q) => q.id === id);

/** Throws when the phone can't store it. */
export function putQueued(q: Queued) {
  const text = JSON.stringify(q);
  try {
    localStorage.setItem(QUEUED + q.id, text);
  } catch {
    // Full: an unsent expense matters more than the copy, which the next sync brings back.
    localStorage.removeItem(SNAPSHOT);
    cache.snapshot = null;
    localStorage.setItem(QUEUED + q.id, text);
  }
  changed();
}

export function removeQueued(id: string) {
  localStorage.removeItem(QUEUED + id);
  changed();
}

/** Add an expense to the queue, or replace the queued one with this id. */
export function enqueue({ id, amountCents, category, note, tag, occurredOn }: ExpenseItem) {
  const before = findQueued(id);
  putQueued({ id, amountCents, category, note, tag, occurredOn, at: before?.at ?? Date.now(), tried: before?.tried });
}

/** Delete a queued expense. */
export function discard(id: string) {
  const q = findQueued(id);
  if (!q) return;
  if (q.tried) putQueued({ ...q, deleted: true, error: undefined });
  else removeQueued(id);
}

/** The server has these now; keep showing them until the page has loaded them (dropSent). */
export function markSent(done: Queued[]) {
  const ids = new Set(done.map((q) => q.id));
  sent = [...sent.filter((q) => !ids.has(q.id)), ...done.map((q) => ({ ...q, sent: true }))];
  // The offline copy gets them too, in case the app is closed before the next full one arrives.
  const copy = readSnapshot();
  if (copy) writeSnapshot({ version: "", expenses: withQueued(copy.expenses, done) });
  changed();
}

export function dropSent(ids: string[]) {
  if (!sent.some((q) => ids.includes(q.id))) return;
  sent = sent.filter((q) => !ids.includes(q.id));
  changed();
}

export function readOverlay(): Overlaid[] {
  if (cache.overlay) return cache.overlay;
  const queue = readQueue();
  const ids = new Set(queue.map((q) => q.id));
  return (cache.overlay = [...sent.filter((q) => !ids.has(q.id)), ...queue]);
}

export function readSnapshot(): Snapshot | null {
  if (cache.snapshot === undefined) cache.snapshot = read<Snapshot>(SNAPSHOT);
  return cache.snapshot;
}

export function writeSnapshot(snapshot: Snapshot) {
  try {
    localStorage.setItem(SNAPSHOT, JSON.stringify(snapshot));
  } catch {
    // No room: better no copy than an outdated one.
    localStorage.removeItem(SNAPSHOT);
  }
  changed(true);
}

/** Signed out: the expenses don't stay readable on this device. Unsent ones are kept for the next sign-in. */
export function forgetSnapshot() {
  try {
    localStorage.removeItem(SNAPSHOT);
    localStorage.removeItem(SYNCED_AT);
  } catch {
    // Storage is blocked: there is no copy.
  }
  changed(true);
}

export const lastSynced = () => read<number>(SYNCED_AT) ?? 0;

export function setLastSynced(at: number) {
  try {
    localStorage.setItem(SYNCED_AT, String(at));
  } catch {
    // Only a label depends on it.
  }
  changed();
}

/** The list (newest date first) with queued expenses in place: first on their date, newest added first. */
export function withQueued(items: ExpenseItem[], queued: Queued[]): (ExpenseItem | Overlaid)[] {
  if (!queued.length) return items;
  const ids = new Set(queued.map((q) => q.id));
  const added = queued.filter((q) => !q.deleted).sort((a, b) => b.at - a.at);
  // The sort is stable, so the server's order within a date stays.
  return [...added, ...items.filter((e) => !ids.has(e.id))].sort((a, b) => (a.occurredOn < b.occurredOn ? 1 : a.occurredOn > b.occurredOn ? -1 : 0));
}

/** Each tag's total, like listTags on the server but from a list (newest date first), most recent date first. */
export function tagTotals(items: ExpenseItem[]): TagTotal[] {
  const totals = new Map<string, TagTotal>();
  for (const e of items) {
    if (!e.tag) continue;
    const key = e.tag.toLowerCase();
    const t = totals.get(key);
    if (t) totals.set(key, { ...t, cents: t.cents + e.amountCents, first: e.occurredOn });
    else totals.set(key, { tag: e.tag, cents: e.amountCents, first: e.occurredOn, last: e.occurredOn });
  }
  return [...totals.values()];
}
