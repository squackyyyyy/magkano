/** Today's date in the device's local timezone as YYYY-MM-DD. */
export function todayLocal(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Stands in for a new expense in the list while it saves. */
export type Placeholder = { placeholder: true; occurredOn: string };

/**
 * The list (newest date first; on the same date, newest added first) with a placeholder where
 * a new expense dated `date` will land: before the first one on or before that date.
 */
export function withPlaceholder<T extends { occurredOn: string }>(items: T[], date: string | null): (T | Placeholder)[] {
  if (!date) return items;
  const i = items.findIndex((t) => t.occurredOn <= date);
  const at = i === -1 ? items.length : i;
  return [...items.slice(0, at), { placeholder: true, occurredOn: date }, ...items.slice(at)];
}
