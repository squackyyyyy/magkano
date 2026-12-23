/**
 * The liquid selection of the segmented control, drawn as one outline per frame (no SVG filter,
 * which phones often don't redraw while things move). The pill stretches toward the new option,
 * leading edge first; mid-way it is two rounded ends joined by a thin neck that curves inward,
 * then the trailing edge catches up and it gathers back into a pill.
 */
export const LIQUID_MS = 560;

/** In px, inside the track: the old and new pills' left edges, each pill's size, and the middle line. */
export type LiquidGeometry = { from: number; to: number; width: number; height: number; cy: number };
/** left/right edges; `end` is each rounded end's radius; `neck` half the neck's thickness; `bulb` each end's length. */
export type LiquidShape = { left: number; right: number; end: number; neck: number; bulb: number };

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export function liquidShape(g: LiquidGeometry, t: number): LiquidShape {
  const d = Math.abs(g.to - g.from);
  const lead = ease(clamp(t / 0.62));
  const trail = ease(clamp((t - 0.32) / 0.68));
  const [left, right] =
    g.to >= g.from ? [g.from + d * trail, g.from + g.width + d * lead] : [g.from - d * lead, g.from + g.width - d * trail];
  const stretch = d === 0 ? 0 : clamp((right - left - g.width) / (0.9 * d));
  const r = g.height / 2;
  return {
    left,
    right,
    end: r * (1 - 0.18 * stretch),
    neck: r * (1 - 0.8 * stretch),
    bulb: Math.min((right - left) / 2, g.width * (1 - 0.45 * stretch)),
  };
}

/** SVG path data for a shape: rounded ends, and an S-curve into the neck on top and bottom. */
export function liquidPath(s: LiquidShape, cy: number): string {
  const { left: L, right: R, end: e, neck: n } = s;
  const mid = (L + R) / 2;
  const back = Math.min(mid, L + Math.max(e, s.bulb - e));
  const front = Math.max(mid, R - Math.max(e, s.bulb - e));
  const k1 = (mid - back) / 2;
  const k2 = (front - mid) / 2;
  const f = (x: number) => Math.round(x * 100) / 100;
  const pt = (x: number, y: number) => `${f(x)} ${f(y)}`;
  const top = cy - e, bot = cy + e;
  return [
    `M ${pt(L + e, top)}`,
    `L ${pt(back, top)}`,
    `C ${pt(back + k1, top)} ${pt(mid - k1, cy - n)} ${pt(mid, cy - n)}`,
    `C ${pt(mid + k2, cy - n)} ${pt(front - k2, top)} ${pt(front, top)}`,
    `L ${pt(R - e, top)}`,
    `A ${f(e)} ${f(e)} 0 0 1 ${pt(R - e, bot)}`,
    `L ${pt(front, bot)}`,
    `C ${pt(front - k2, bot)} ${pt(mid + k2, cy + n)} ${pt(mid, cy + n)}`,
    `C ${pt(mid - k1, cy + n)} ${pt(back + k1, bot)} ${pt(back, bot)}`,
    `L ${pt(L + e, bot)}`,
    `A ${f(e)} ${f(e)} 0 0 1 ${pt(L + e, top)}`,
    "Z",
  ].join(" ");
}
