/** Stored in expenses.category: add new ones freely, but never rename or remove an id that has been used. */
export const CATEGORY_IDS = ["food", "groceries", "transport", "bills", "shopping", "health", "fun", "other"] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  food: "Food",
  groceries: "Groceries",
  transport: "Transport",
  bills: "Bills",
  shopping: "Shopping",
  health: "Health",
  fun: "Fun",
  other: "Other",
};

/** Icons as 24px outlines, same style as Icons.tsx. */
export const CATEGORY_PATHS: Record<CategoryId, string> = {
  food: "M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14h-3V8c0-3 1.3-5 3-5Z",
  groceries: "M3 4h2.5l2.2 11h10.6L20.5 7.5H6.2M9 20v.01M17 20v.01",
  transport: "M6 4h12a2 2 0 0 1 2 2v11H4V6a2 2 0 0 1 2-2ZM4 11h16M7 17v3M17 17v3M8 14v.01M16 14v.01",
  bills: "M6 3h12v18l-3-2-3 2-3-2-3 2ZM9.5 8h5M9.5 12h5",
  shopping: "M5 8h14l1 13H4ZM9 11V7a3 3 0 0 1 6 0v4",
  health: "M12 20S4 15.2 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15.2 12 20 12 20Z",
  fun: "M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4ZM14 6v2M14 11v2M14 16v2",
  other: "M5 12v.01M12 12v.01M19 12v.01",
};
