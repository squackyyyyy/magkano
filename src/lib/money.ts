export type ParseResult = { ok: true; cents: number } | { ok: false; error: string };

export const MAX_CENTS = 1_000_000_000; // 10,000,000.00

const INVALID = "Enter a valid amount, like 1,250.50.";

/**
 * Parse a user-typed amount into integer cents. Never uses float math.
 * Accepts an optional leading currency symbol and commas only as thousands separators;
 * anything else (letters, "12,50") is rejected rather than guessed at.
 */
export function parseAmount(input: string): ParseResult {
  const s = input.replace(/\s+/g, "").replace(/^[₱$€£¥]/, "");
  if (s === "") return { ok: false, error: "Enter an amount." };
  if (s.startsWith("-")) return { ok: false, error: "Amount must be more than zero." };
  const m = /^(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d*))?$/.exec(s);
  if (!m) return { ok: false, error: INVALID };
  const whole = m[1].replace(/,/g, "");
  const frac = m[2] ?? "";
  if (frac.length > 2) return { ok: false, error: "Use at most 2 decimal places." };
  if (whole === "" && frac === "") return { ok: false, error: INVALID };
  const cents = Number(whole || "0") * 100 + Number(frac.padEnd(2, "0"));
  if (cents <= 0) return { ok: false, error: "Amount must be more than zero." };
  if (cents > MAX_CENTS) return { ok: false, error: "That amount is too large." };
  return { ok: true, cents };
}

/** Fixed locale so server and client render identical strings (no hydration mismatch). */
export const LOCALE = "en-US";

export function formatMoney(cents: number, currency: string, locale: string = LOCALE): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "narrowSymbol" }).format(cents / 100);
}

export function currencySymbol(currency: string, locale: string = LOCALE): string {
  return (
    new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "narrowSymbol" })
      .formatToParts(0)
      .find((p) => p.type === "currency")?.value ?? currency
  );
}
