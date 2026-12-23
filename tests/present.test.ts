import { describe, expect, it } from "vitest";
import { todayLocal, withPlaceholder } from "@/lib/present";

describe("withPlaceholder (where a new entry will land)", () => {
  const items = [
    { id: "a", occurredOn: "2026-12-14" },
    { id: "b", occurredOn: "2026-12-01" },
    { id: "c", occurredOn: "2026-11-30" },
    { id: "d", occurredOn: "2026-10-05" },
  ];
  const ids = (date: string | null) => withPlaceholder(items, date).map((x) => ("placeholder" in x ? "NEW" : x.id));

  it("no date: the list as is", () => {
    expect(ids(null)).toEqual(["a", "b", "c", "d"]);
  });
  it("today or later: at the top", () => {
    expect(ids("2026-12-15")).toEqual(["NEW", "a", "b", "c", "d"]);
  });
  it("same date as an entry: before it (newest added first)", () => {
    expect(ids("2026-12-01")).toEqual(["a", "NEW", "b", "c", "d"]);
  });
  it("between dates, and older than everything", () => {
    expect(ids("2026-11-15")).toEqual(["a", "b", "c", "NEW", "d"]);
    expect(ids("2025-01-01")).toEqual(["a", "b", "c", "d", "NEW"]);
  });
  it("an empty list", () => {
    expect(withPlaceholder([], "2026-12-14")).toEqual([{ placeholder: true, occurredOn: "2026-12-14" }]);
  });
});

describe("todayLocal", () => {
  it("uses local calendar date, not UTC", () => {
    // 2026-12-14 23:30 local time
    const d = new Date(2026, 11, 14, 23, 30);
    expect(todayLocal(d)).toBe("2026-12-14");
  });
});
