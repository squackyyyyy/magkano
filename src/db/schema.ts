import { sql } from "drizzle-orm";
import { check, date, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { CATEGORY_IDS } from "../lib/categories";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Google accounts the owner let in. The owner (OWNER_EMAIL) needs no row. */
export const invites = pgTable("invites", {
  /** Lowercase. */
  email: text("email").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id),
    amountCents: integer("amount_cents").notNull(),
    category: text("category", { enum: CATEGORY_IDS }).notNull(),
    note: text("note").notNull().default(""),
    /** One optional label, such as a trip. "" means none. */
    tag: text("tag").notNull().default(""),
    occurredOn: date("occurred_on", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("expenses_amount_positive", sql`${t.amountCents} > 0`),
    index("expenses_user_id_occurred_on_idx").on(t.userId, t.occurredOn),
  ],
);

export type User = typeof users.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
