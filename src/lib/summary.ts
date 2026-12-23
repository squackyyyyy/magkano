import type { CategoryId } from "./categories";
import { LOCALE } from "./money";

type Item = { amountCents: number; category: CategoryId; occurredOn: string };

export const sumCents = (items: { amountCents: number }[]) => items.reduce((n, e) => n + e.amountCents, 0);

export type CategoryTotal = { category: CategoryId; cents: number; count: number; share: number };

/** Spending per category, biggest first. `share` is the fraction (0 to 1) of the total. */
export function byCategory(items: Item[]): CategoryTotal[] {
  const total = sumCents(items);
  const map = new Map<CategoryId, { cents: number; count: number }>();
  for (const e of items) {
    const t = map.get(e.category) ?? { cents: 0, count: 0 };
    map.set(e.category, { cents: t.cents + e.amountCents, count: t.count + 1 });
  }
  return [...map].map(([category, t]) => ({ category, ...t, share: t.cents / total })).sort((a, b) => b.cents - a.cents);
}

export function shareText(share: number): string {
  return share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`;
}

/** Consecutive items of the same day, keeping order. */
export function groupByDay<T extends { occurredOn: string }>(items: T[]): { day: string; items: T[] }[] {
  const days: { day: string; items: T[] }[] = [];
  for (const item of items) {
    const last = days.at(-1);
    if (last?.day === item.occurredOn) last.items.push(item);
    else days.push({ day: item.occurredOn, items: [item] });
  }
  return days;
}

const dateText = (day: string, year: boolean) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE, { month: "short", day: "numeric", ...(year && { year: "numeric" }) });
};

/** "Dec 20 – Dec 24, 2026"; the first year too when it differs; one date when both are the same day. */
export function rangeText(first: string, last: string): string {
  if (first === last) return dateText(last, true);
  return `${dateText(first, first.slice(0, 4) !== last.slice(0, 4))} – ${dateText(last, true)}`;
}

export function dayLabel(day: string, today: string): string {
  const [y, m, d] = day.split("-").map(Number);
  if (day === today) return "Today";
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  if (next === today) return "Yesterday";
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE, { weekday: "short", month: "short", day: "numeric" });
}
