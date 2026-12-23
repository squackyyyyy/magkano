import { LOCALE } from "./money";

/** Months are "YYYY-MM" strings, days "YYYY-MM-DD"; both sort and compare as text. */
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const HOUR = 3_600_000;

export const isMonth = (v: unknown): v is string => typeof v === "string" && MONTH.test(v);
export const monthOf = (isoDate: string) => isoDate.slice(0, 7);

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const n = y * 12 + (m - 1) + by;
  return `${String(Math.floor(n / 12)).padStart(4, "0")}-${String((n % 12) + 1).padStart(2, "0")}`;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(LOCALE, { month: "long", year: "numeric" });
}

/**
 * The months the server loads (from inclusive, before exclusive, both first-of-month dates).
 * With no month asked for, that's "this month" on the person's device, whose time zone the server
 * doesn't know: near a month's edge it loads both candidates and the page picks one.
 */
export function monthWindow(month: string | null, now = new Date()): { from: string; before: string } {
  const at = (hours: number) => new Date(now.getTime() + hours * HOUR).toISOString().slice(0, 7);
  return { from: `${month ?? at(-12)}-01`, before: `${shiftMonth(month ?? at(14), 1)}-01` };
}
