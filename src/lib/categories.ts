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
