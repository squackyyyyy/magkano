import { describe, expect, it } from "vitest";
import { clip, imageContent, MAX_LINES, wrap } from "@/lib/share-image";
import type { ExpenseItem } from "@/server/queries";

const item = (over: Partial<ExpenseItem>): ExpenseItem => ({ id: "x", amountCents: 15000, category: "food", note: "", tag: "Siargao trip", occurredOn: "2026-12-21", ...over });
// Newest first, as the server lists them.
const trip = [
  item({ note: "Milk tea" }),
  item({ note: "Island hopping", category: "fun", amountCents: 150000, occurredOn: "2026-12-20" }),
  item({ category: "transport", amountCents: 30000, occurredOn: "2026-12-19" }),
];
// One unit per character.
const ctx = { measureText: (text: string) => ({ width: [...text].length }) as TextMetrics };

describe("share image", () => {
  it("asks how much the trip was and answers with its total and categories", () => {
    expect(imageContent([item({ tag: "", amountCents: 99 }), ...trip], { tag: "Siargao trip" }, "categories")).toEqual({
      title: "Magkano ang\nSiargao trip?",
      total: "₱1,950",
      detail: "Dec 19 – Dec 21, 2026",
      lines: [
        { category: "fun", label: "Fun", amount: "₱1,500" },
        { category: "transport", label: "Transport", amount: "₱300" },
        { category: "food", label: "Food", amount: "₱150" },
      ],
    });
  });

  it("shows centavos everywhere as soon as one amount has them", () => {
    const { total, lines } = imageContent([...trip, item({ amountCents: 1050 })], "all", "categories");
    expect([total, lines[0].amount]).toEqual(["₱1,960.50", "₱1,500.00"]);
  });

  it("lists each expense oldest first, by note or else category", () => {
    const { title, detail, lines } = imageContent(trip, { month: "2026-12" }, "expenses");
    expect([title, detail]).toEqual(["Magkano ang\nDecember 2026?", "3 expenses"]);
    expect(lines.map((l) => l.label)).toEqual(["Transport", "Island hopping", "Milk tea"]);
  });

  it("keeps a long list short without losing any money", () => {
    const many = Array.from({ length: 30 }, (_, i) => item({ amountCents: (i + 1) * 100 }));
    const { title, lines } = imageContent(many, "all", "expenses");
    expect(title).toBe("Magkano lahat?");
    expect(lines).toHaveLength(MAX_LINES);
    expect(lines[0].amount).toBe("₱30");
    expect(lines.at(-1)).toEqual({ category: null, label: "21 more", amount: "₱231" });
  });

  it("fits text to the width", () => {
    expect(clip(ctx, "Halo-halo", 9)).toBe("Halo-halo");
    expect(clip(ctx, "Halo halo", 6)).toBe("Halo…");
    expect(wrap(ctx, "Magkano ang Siargao trip?", 13, 3)).toEqual(["Magkano ang", "Siargao trip?"]);
    expect(wrap(ctx, "a b c d", 1, 2)).toEqual(["a", "…"]);
    expect(wrap(ctx, "Napakahabangsalita po", 8, 3)).toEqual(["Napakah…", "po"]);
  });
});
