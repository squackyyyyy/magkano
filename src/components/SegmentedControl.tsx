"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { LIQUID_MS, liquidPath, liquidShape, type LiquidGeometry } from "@/lib/liquid";

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  name: string;
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
};

/**
 * Segmented control whose selection moves like liquid (src/lib/liquid.ts): on a change, one SVG
 * outline is redrawn every frame as the pill stretches to the new option through a thin, curved
 * neck. At rest it is the plain crisp pill. With reduced motion it simply moves.
 */
export function SegmentedControl<T extends string>({ name, label, options, value, onChange }: Props<T>) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  // The move being animated: from which option, and a counter so each change restarts it.
  const [move, setMove] = useState<{ from: number; to: number; n: number } | null>(null);
  const [last, setLast] = useState(index);
  if (last !== index) {
    setLast(index);
    setMove((m) => ({ from: last, to: index, n: (m?.n ?? 0) + 1 }));
  }
  const track = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);
  const count = options.length;

  // Layout effect: the first frame is drawn before the browser paints, so nothing flickers.
  useLayoutEffect(() => {
    const el = track.current, p = path.current, s = svg.current;
    if (!move || !el || !p || !s) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMove(null);
      return;
    }
    const { width: W, height: H } = el.getBoundingClientRect();
    const w = (W - 6 - (count - 1) * 2) / count;
    const x = (i: number) => 3 + i * (w + 2);
    const g: LiquidGeometry = { from: x(move.from), to: x(move.to), width: w, height: H - 6, cy: H / 2 };
    s.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const start = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const t = Math.min(1, (now - start) / LIQUID_MS);
      p.setAttribute("d", liquidPath(liquidShape(g, t), g.cy));
      if (t < 1) frame = requestAnimationFrame(draw);
      else setMove((m) => (m && m.n === move.n ? null : m));
    };
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [move, count]);

  const vars = { "--n": count, "--i": index } as CSSProperties;

  return (
    <div ref={track} className="segmented" role="radiogroup" aria-label={label} style={vars}>
      <span className="segmented__liquid" aria-hidden>
        {move ? (
          <svg ref={svg} className="segmented__svg" preserveAspectRatio="none" focusable="false">
            <path ref={path} className="segmented__shape" />
          </svg>
        ) : (
          <span className="segmented__blob" />
        )}
      </span>
      {options.map((o) => (
        <label key={o.value} className="segmented__item">
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          {o.label}
        </label>
      ))}
    </div>
  );
}
