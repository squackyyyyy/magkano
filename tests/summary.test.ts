import { describe, expect, it } from "vitest";
import { isMonth, monthLabel, monthWindow, shiftMonth } from "@/lib/month";
import { byCategory, dayLabel, groupByDay, rangeText, shareText, sumCents } from "@/lib/summary";

const e = (category: "food" | "bills", amountCents: number, occurredOn = "2026-12-14") => ({ category, amountCents, occurredOn });

describe("months", () => {
  it("accepts only YYYY-MM", () => {
    expect(isMonth("2026-12")).toBe(true);
    for (const bad of ["2026-13", "2026-00", "2026-1", "", undefined, ["2026-12"]]) expect(isMonth(bad)).toBe(false);
  });
  it("shifts across years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
  it("labels", () => expect(monthLabel("2026-12")).toBe("December 2026"));
  it("loads exactly the month asked for", () => {
    expect(monthWindow("2026-12")).toEqual({ from: "2026-12-01", before: "2027-01-01" });
  });
  it("loads this month, and both candidates near a month's edge", () => {
    expect(monthWindow(null, new Date("2026-12-14T12:00:00Z"))).toEqual({ from: "2026-12-01", before: "2027-01-01" });
    // Already January in Manila, still December in UTC (and the other way round just after).
    expect(monthWindow(null, new Date("2026-12-31T20:00:00Z"))).toEqual({ from: "2026-12-01", before: "2027-02-01" });
    expect(monthWindow(null, new Date("2027-01-01T05:00:00Z"))).toEqual({ from: "2026-12-01", before: "2027-02-01" });
  });
});

describe("summaries", () => {
  it("totals per category, biggest first", () => {
    const items = [e("food", 100), e("bills", 700), e("food", 200)];
    expect(sumCents(items)).toBe(1000);
    expect(byCategory(items)).toEqual([
      { category: "bills", cents: 700, count: 1, share: 0.7 },
      { category: "food", cents: 300, count: 2, share: 0.3 },
    ]);
    expect(byCategory([])).toEqual([]);
  });
  it("writes shares, never 0% for something spent", () => {
    expect([shareText(1), shareText(0.336), shareText(0.004)]).toEqual(["100%", "34%", "<1%"]);
  });
  it("groups by day, keeping order", () => {
    const a = e("food", 1), b = e("bills", 2), c = e("food", 3, "2026-12-13");
    expect(groupByDay([a, b, c])).toEqual([
      { day: "2026-12-14", items: [a, b] },
      { day: "2026-12-13", items: [c] },
    ]);
  });
  it("writes date ranges", () => {
    expect(rangeText("2026-12-20", "2026-12-24")).toBe("Dec 20 – Dec 24, 2026");
    expect(rangeText("2026-12-28", "2027-01-03")).toBe("Dec 28, 2026 – Jan 3, 2027");
    expect(rangeText("2026-12-20", "2026-12-20")).toBe("Dec 20, 2026");
  });
  it("names days, across a year's edge too", () => {
    expect(dayLabel("2027-01-01", "2027-01-01")).toBe("Today");
    expect(dayLabel("2026-12-31", "2027-01-01")).toBe("Yesterday");
    expect(dayLabel("2026-12-21", "2026-12-23")).toBe("Mon, Dec 21");
  });
});
