import { describe, expect, it } from "vitest";
import { formatMoney, parseAmount } from "@/lib/money";

describe("parseAmount", () => {
  it("accepts thousands separators and cents", () => {
    expect(parseAmount("1,250.50")).toEqual({ ok: true, cents: 125050 });
  });
  it("strips a currency symbol", () => {
    expect(parseAmount("₱100")).toEqual({ ok: true, cents: 10000 });
  });
  it("accepts a leading decimal point", () => {
    expect(parseAmount(".5")).toEqual({ ok: true, cents: 50 });
  });
  it("trims whitespace", () => {
    expect(parseAmount(" 42 ")).toEqual({ ok: true, cents: 4200 });
  });
  it.each(["0", "-3", "1.999", "", "abc", "1e5", "0.00", "."])("rejects %j", (bad) => {
    const r = parseAmount(bad);
    expect(r.ok).toBe(false);
  });
  it("rejects amounts above 10,000,000.00", () => {
    expect(parseAmount("100000000").ok).toBe(false);
    expect(parseAmount("10000000")).toEqual({ ok: true, cents: 1_000_000_000 });
  });
  it("gives a readable error", () => {
    const r = parseAmount("-3");
    expect(r.ok === false && r.error.length > 0).toBe(true);
  });
});

describe("formatMoney", () => {
  it("formats PHP", () => {
    expect(formatMoney(125050, "PHP", "en-PH")).toBe("₱1,250.50");
  });
  it("formats zero-decimal currencies without cents", () => {
    expect(formatMoney(10000, "JPY", "en-US")).toBe("¥100");
  });
});

import { currencySymbol } from "@/lib/money";
describe("currencySymbol", () => {
  it("returns the narrow symbol", () => {
    expect(currencySymbol("PHP")).toBe("₱");
    expect(currencySymbol("USD")).toBe("$");
  });
});

describe("parseAmount rejects ambiguous or mistyped input instead of guessing", () => {
  it.each(["12,50", "1O0", "abc5xyz", "1,2,3", "5 apples"])("rejects %j", (bad) => {
    expect(parseAmount(bad)).toEqual({ ok: false, error: "Enter a valid amount, like 1,250.50." });
  });
  it("still accepts symbols and grouped thousands", () => {
    expect(parseAmount("$ 1,234,567.8")).toEqual({ ok: true, cents: 123456780 });
    expect(parseAmount("€5")).toEqual({ ok: true, cents: 500 });
  });
});
