import type { SVGProps } from "react";
import { CATEGORY_PATHS, type CategoryId } from "@/lib/categories";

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
      <path d={CATEGORY_PATHS[id]} />
    </svg>
  );
}
