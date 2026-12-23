import { describe, expect, it } from "vitest";
import { LIQUID_MS, liquidPath, liquidShape } from "@/lib/liquid";

// Two options in a 300 × 48 track: each pill is 145 × 42 (3px padding, 2px gap).
const g = { from: 3, to: 150, width: 145, height: 42, cy: 24 };

describe("liquidShape", () => {
  it("starts as the pill on the old option and ends as the pill on the new one", () => {
    expect(liquidShape(g, 0)).toMatchObject({ left: 3, right: 148, neck: 21 });
    expect(liquidShape(g, 1)).toMatchObject({ left: 150, right: 295, neck: 21 });
    expect(liquidShape({ ...g, from: 150, to: 3 }, 1)).toMatchObject({ left: 3, right: 148 });
  });
  it("stretches mid-way with a neck much thinner than its two ends", () => {
    const s = liquidShape(g, 0.5);
    expect(s.right - s.left).toBeGreaterThan(145 + 60);
    expect(s.neck).toBeLessThan(s.end * 0.5);
    expect(s.end).toBeLessThan(21);
  });
  it("leads with the edge on the side it moves toward", () => {
    const right = liquidShape(g, 0.25);
    expect(right.right - 148).toBeGreaterThan(right.left - 3);
    const left = liquidShape({ ...g, from: 150, to: 3 }, 0.25);
    expect(150 - left.left).toBeGreaterThan(295 - left.right);
  });
  it("takes about half a second", () => {
    expect(LIQUID_MS).toBeGreaterThanOrEqual(450);
    expect(LIQUID_MS).toBeLessThanOrEqual(700);
  });
});

describe("liquidPath", () => {
  it("is one closed outline whose neck curves inward", () => {
    const d = liquidPath(liquidShape(g, 0.5), 24);
    expect(d.startsWith("M")).toBe(true);
    expect(d.trim().endsWith("Z")).toBe(true);
    expect((d.match(/C/g) ?? []).length).toBe(4);
    expect(d).not.toMatch(/NaN|Infinity/);
  });
});
