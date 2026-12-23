import type { SVGProps } from "react";
import type { CategoryId } from "@/lib/categories";

/** Same 24px outline style as Icons.tsx. */
const PATHS: Record<CategoryId, string> = {
  food: "M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14h-3V8c0-3 1.3-5 3-5Z",
  groceries: "M3 4h2.5l2.2 11h10.6L20.5 7.5H6.2M9 20v.01M17 20v.01",
  transport: "M6 4h12a2 2 0 0 1 2 2v11H4V6a2 2 0 0 1 2-2ZM4 11h16M7 17v3M17 17v3M8 14v.01M16 14v.01",
  bills: "M6 3h12v18l-3-2-3 2-3-2-3 2ZM9.5 8h5M9.5 12h5",
  shopping: "M5 8h14l1 13H4ZM9 11V7a3 3 0 0 1 6 0v4",
  health: "M12 20S4 15.2 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15.2 12 20 12 20Z",
  fun: "M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4ZM14 6v2M14 11v2M14 16v2",
  other: "M5 12v.01M12 12v.01M19 12v.01",
};

export function CategoryIcon({ id, ...p }: { id: CategoryId } & Omit<SVGProps<SVGSVGElement>, "id">) {
  return (
    <svg
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={id === "other" ? 3 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...p}
    >
      <path d={PATHS[id]} />
    </svg>
  );
}
