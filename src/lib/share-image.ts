import type { ExpenseItem } from "@/server/queries";
import { CATEGORY_LABELS, CATEGORY_PATHS, type CategoryId } from "./categories";
import { CURRENCY } from "./currency";
import { exportName, inScope, type Scope } from "./export";
import { formatMoney } from "./money";
import { monthLabel } from "./month";
import { byCategory, rangeText, sumCents } from "./summary";

/** What the image lists, and the text colour that suits the photo it goes on. */
export type ImageLook = { list: "categories" | "expenses"; text: "white" | "black" };

type Line = { category: CategoryId | null; label: string; amount: string };
/** `title` has a line break before the name, so "Siargao trip" stays together. */
export type ImageContent = { title: string; total: string; detail: string; lines: Line[] };

/** More than this and the image gets too tall for a post. */
export const MAX_LINES = 10;

/** The words on the image. */
export function imageContent(items: ExpenseItem[], scope: Scope, list: ImageLook["list"]): ImageContent {
  const chosen = inScope(items, scope);
  // Whole pesos read better, but only when that hides nothing.
  const whole = chosen.every((e) => e.amountCents % 100 === 0);
  const money = (cents: number) => (whole ? formatMoney(cents, CURRENCY).replace(/\.00$/, "") : formatMoney(cents, CURRENCY));
  return {
    title: scope === "all" ? "Magkano lahat?" : `Magkano ang\n${"month" in scope ? monthLabel(scope.month) : scope.tag}?`,
    total: money(sumCents(chosen)),
    detail: scope !== "all" && "month" in scope ? `${chosen.length} ${chosen.length === 1 ? "expense" : "expenses"}` : rangeText(chosen[0].occurredOn, chosen.at(-1)!.occurredOn),
    lines:
      list === "categories"
        ? byCategory(chosen).map((c) => ({ category: c.category, label: CATEGORY_LABELS[c.category], amount: money(c.cents) }))
        : expenseLines(chosen, money),
  };
}

/** Every expense, oldest first; when there are too many, the biggest ones and the rest as one line. */
function expenseLines(chosen: ExpenseItem[], money: (cents: number) => string): Line[] {
  const kept = new Set(chosen.length > MAX_LINES ? [...chosen].sort((a, b) => b.amountCents - a.amountCents).slice(0, MAX_LINES - 1) : chosen);
  const rest = chosen.filter((e) => !kept.has(e));
  return [
    ...chosen.filter((e) => kept.has(e)).map((e) => ({ category: e.category, label: e.note || CATEGORY_LABELS[e.category], amount: money(e.amountCents) })),
    ...(rest.length ? [{ category: null, label: `${rest.length} more`, amount: money(sumCents(rest)) }] : []),
  ];
}

const WIDTH = 1080;
/** Room for the shadow, no more: the image is placed by its edges. */
const PAD = 36;
const RIGHT = WIDTH - PAD;
const TITLE = { size: 108, line: 108 };
const TOTAL = 212;
const ROW = 98;

/** A PNG with nothing behind the text, to lay over a photo. */
export async function shareImage(items: ExpenseItem[], scope: Scope, look: ImageLook, today: string): Promise<File> {
  const content = imageContent(items, scope, look.list);
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-source-sans") || "sans-serif";
  const font = (weight: 600 | 800, size: number, names = family) => `${weight} ${size}px ${names}`;
  // The font comes in pieces, by character: ask for the ones used here ("₱" is in a rarer piece).
  const words = JSON.stringify(content) + "…Magkano";
  // Only the font itself: its stand-in is the device's own Arial, and loading fails where there is none.
  const main = family.split(",")[0];
  await Promise.all([document.fonts.load(font(600, 60, main), words), document.fonts.load(font(800, 60, main), words)]);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = font(800, TITLE.size);
  const title = content.title.split("\n").flatMap((part) => wrap(ctx, part, RIGHT - PAD, 2));
  const titleEnd = PAD + title.length * TITLE.line;
  const rowsTop = titleEnd + 368;
  const rowsEnd = rowsTop + content.lines.length * ROW;
  canvas.width = WIDTH;
  canvas.height = rowsEnd + 216;

  const ink = look.text === "white" ? "#fff" : "#131313";
  ctx.fillStyle = ctx.strokeStyle = ink;
  ctx.lineCap = ctx.lineJoin = "round";
  // Keeps the text readable where the photo is close to its own colour.
  ctx.shadowColor = look.text === "white" ? "rgba(0, 0, 0, 0.45)" : "rgba(255, 255, 255, 0.6)";
  ctx.shadowBlur = 18;

  ctx.font = font(800, TITLE.size);
  title.forEach((line, i) => ctx.fillText(line, PAD, PAD + 84 + i * TITLE.line));
  ctx.font = font(800, TOTAL);
  const fit = Math.min(1, (RIGHT - PAD) / ctx.measureText(content.total).width);
  ctx.font = font(800, TOTAL * fit);
  ctx.fillText(content.total, PAD - 4, titleEnd + 188);
  ctx.font = font(600, 56);
  ctx.fillText(content.detail, PAD, titleEnd + 276);

  stitches(ctx, rowsTop - 34);
  content.lines.forEach((line, i) => {
    const y = rowsTop + i * ROW + 72;
    if (line.category) {
      ctx.save();
      ctx.translate(PAD - 4, y - 54);
      ctx.scale(2.9, 2.9);
      ctx.lineWidth = line.category === "other" ? 3 : 2;
      ctx.stroke(new Path2D(CATEGORY_PATHS[line.category]));
      ctx.restore();
    }
    ctx.font = font(800, 62);
    const amount = ctx.measureText(line.amount).width;
    ctx.fillText(line.amount, RIGHT - amount, y);
    ctx.font = font(600, 62);
    ctx.fillText(clip(ctx, line.label, RIGHT - amount - 40 - 132), 132, y);
  });
  stitches(ctx, rowsEnd + 34);

  pocket(ctx, PAD, rowsEnd + 74);
  ctx.fillStyle = ink;
  ctx.font = font(800, 62);
  ctx.fillText("Magkano", PAD + 116, rowsEnd + 150);

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("no image");
  return new File([blob], exportName(scope, "png", today), { type: "image/png" });
}

/** The seam of the pocket in the app's icon, as a divider. */
function stitches(ctx: CanvasRenderingContext2D, y: number) {
  const count = 22;
  const step = (RIGHT - PAD) / (count - 0.4);
  ctx.save();
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    ctx.moveTo(PAD + i * step + 3.5, y);
    ctx.lineTo(PAD + (i + 0.6) * step - 3.5, y);
  }
  ctx.stroke();
  ctx.restore();
}

/** The coin in a pocket from the app's icon, about 92 by 104. */
function pocket(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const circle = (r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(46, 34, r, 0, 2 * Math.PI);
    ctx.fill();
  };
  ctx.save();
  ctx.translate(x, y);
  circle(34, "#f9c040");
  ctx.shadowColor = "transparent";
  circle(25, "#ffe6a0");
  circle(20, "#f9c040");
  ctx.fillStyle = "#dbe9ff";
  ctx.fill(new Path2D("M0 52Q0 46 6 46H86Q92 46 92 52V76Q92 88 80 92L52 102Q46 104 40 102L12 92Q0 88 0 76Z"));
  ctx.strokeStyle = "#5f95ea";
  ctx.lineWidth = 3.5;
  ctx.setLineDash([5, 7]);
  ctx.stroke(new Path2D("M9 55V75Q9 81 16 84L46 94L76 84Q83 81 83 75V55"));
  ctx.restore();
}

type Measure = Pick<CanvasRenderingContext2D, "measureText">;

/** `text`, cut with "…" to fit the width. */
export function clip(ctx: Measure, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  const letters = [...text];
  while (letters.length && ctx.measureText(letters.join("").trimEnd() + "…").width > width) letters.pop();
  return letters.join("").trimEnd() + "…";
}

/** `text` over as many lines as it needs, at most `max`; the last one is cut to fit. */
export function wrap(ctx: Measure, text: string, width: number, max: number): string[] {
  const lines = [""];
  for (const word of text.split(" ")) {
    const longer = `${lines.at(-1)} ${word}`.trimStart();
    if (!lines.at(-1) || lines.length === max || ctx.measureText(longer).width <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines.map((line) => clip(ctx, line, width));
}
