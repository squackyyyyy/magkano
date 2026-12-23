import { describe, expect, it } from "vitest";
import { dateSchema } from "@/lib/validation";

describe("dateSchema", () => {
  it("accepts real dates", () => {
    expect(dateSchema.safeParse("2026-12-14").success).toBe(true);
    expect(dateSchema.safeParse("2028-02-29").success).toBe(true);
  });
  it("rejects malformed or impossible dates", () => {
    for (const d of ["2026-02-30", "2026-13-01", "14/12/2026", "", "2026-1-1"]) expect(dateSchema.safeParse(d).success).toBe(false);
  });
});
