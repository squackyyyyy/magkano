import type { ExpenseItem } from "@/server/queries";
import { CATEGORY_LABELS, CATEGORY_PATHS, type CategoryId } from "./categories";
import { CURRENCY } from "./currency";
import { exportName, inScope, type Scope } from "./export";
import { formatMoney } from "./money";
import { monthLabel } from "./month";
import { byCategory, rangeText, sumCents } from "./summary";

/** `text` suits the photo: the one behind it, or the one it will be laid over when there's none. */
export type ImageLook = { size: "story" | "post"; list: "categories" | "expenses"; text: "white" | "black"; photo: HTMLCanvasElement | null };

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

/** Instagram's sizes. The text stays `side` from the edges and, in a story, clear of the app's own buttons above and below. */
const FRAMES = {
  story: { width: 1080, height: 1920, side: 72, top: 250, bottom: 250, scale: 0.93 },
  post: { width: 1080, height: 1350, side: 72, top: 72, bottom: 72, scale: 0.84 },
} as const;

/** The text is laid out this wide, then scaled into the frame. */
const WIDTH = 1008;
const TITLE = { size: 108, line: 108 };
const TOTAL = 212;
const ROW = 98;

/** The text on a photo, or on nothing: then it's a transparent PNG, to lay over one elsewhere. */
export async function shareImage(items: ExpenseItem[], scope: Scope, look: ImageLook, today: string): Promise<File> {
  const content = imageContent(items, scope, look.list);
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-source-sans") || "sans-serif";
  const font = (weight: 600 | 800, size: number, names = family) => `${weight} ${size}px ${names}`;
  // The font comes in pieces, by character: ask for the ones used here ("₱" is in a rarer piece).
  const words = JSON.stringify(content) + "…Magkano";
  // Only the font itself: its stand-in is the device's own Arial, and loading fails where there is none.
  const main = family.split(",")[0];
  await Promise.all([document.fonts.load(font(600, 60, main), words), document.fonts.load(font(800, 60, main), words)]);

  const frame = FRAMES[look.size];
  const canvas = Object.assign(document.createElement("canvas"), { width: frame.width, height: frame.height });
  const ctx = canvas.getContext("2d")!;
  ctx.font = font(800, TITLE.size);
  const title = content.title.split("\n").flatMap((part) => wrap(ctx, part, WIDTH, 2));
  const titleEnd = title.length * TITLE.line;
  const rowsTop = titleEnd + 368;
  const rowsEnd = rowsTop + content.lines.length * ROW;
  const height = rowsEnd + 180;

  const white = look.text === "white";
  if (look.photo) {
    drawCover(ctx, look.photo, frame.width, frame.height);
    ctx.fillStyle = white ? "rgba(0, 0, 0, 0.25)" : "rgba(255, 255, 255, 0.35)";
    ctx.fillRect(0, 0, frame.width, frame.height);
  }

  // At the bottom, so whoever is in the photo keeps their face.
  const scale = Math.min(frame.scale, (frame.height - frame.top - frame.bottom) / height);
  ctx.translate(frame.side, frame.height - frame.bottom - height * scale);
  ctx.scale(scale, scale);

  const ink = white ? "#fff" : "#131313";
  ctx.fillStyle = ctx.strokeStyle = ink;
  ctx.lineCap = ctx.lineJoin = "round";
  // Keeps the text readable where the photo is close to its own color.
  ctx.shadowColor = white ? "rgba(0, 0, 0, 0.45)" : "rgba(255, 255, 255, 0.6)";
  ctx.shadowBlur = 18;

  title.forEach((line, i) => ctx.fillText(line, 0, 84 + i * TITLE.line));
  ctx.font = font(800, TOTAL);
  const fit = Math.min(1, WIDTH / ctx.measureText(content.total).width);
  ctx.font = font(800, TOTAL * fit);
  ctx.fillText(content.total, -4, titleEnd + 188);
  ctx.font = font(600, 56);
  ctx.fillText(content.detail, 0, titleEnd + 276);

  stitches(ctx, rowsTop - 34);
  content.lines.forEach((line, i) => {
    const y = rowsTop + i * ROW + 72;
    if (line.category) {
      ctx.save();
      ctx.translate(-4, y - 54);
      ctx.scale(2.9, 2.9);
      ctx.lineWidth = line.category === "other" ? 3 : 2;
      ctx.stroke(new Path2D(CATEGORY_PATHS[line.category]));
      ctx.restore();
    }
    ctx.font = font(800, 62);
    const amount = ctx.measureText(line.amount).width;
    ctx.fillText(line.amount, WIDTH - amount, y);
    ctx.font = font(600, 62);
    ctx.fillText(clip(ctx, line.label, WIDTH - amount - 40 - 96), 96, y);
  });
  stitches(ctx, rowsEnd + 34);

  pocket(ctx, 0, rowsEnd + 74);
  ctx.fillStyle = ink;
  ctx.font = font(800, 62);
  ctx.fillText("Magkano", 116, rowsEnd + 150);

  const [type, ext] = look.photo ? (["image/jpeg", "jpg"] as const) : (["image/png", "png"] as const);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.92));
  if (!blob) throw new Error("no image");
  return new File([blob], exportName(scope, ext, today), { type });
}

/** A copy just big enough for either size: a phone's photos are many times larger, and it's drawn again on every change. */
export function shrink(img: HTMLImageElement): HTMLCanvasElement {
  const scale = Math.min(1, Math.max(FRAMES.story.width / img.naturalWidth, FRAMES.story.height / img.naturalHeight));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Fill the frame with the photo, cutting off what sticks out on either side. */
function drawCover(ctx: CanvasRenderingContext2D, photo: HTMLCanvasElement, width: number, height: number) {
  const scale = Math.max(width / photo.width, height / photo.height);
  const [w, h] = [photo.width * scale, photo.height * scale];
  ctx.drawImage(photo, (width - w) / 2, (height - h) / 2, w, h);
}

/** The seam of the pocket in the app's icon, as a divider. */
function stitches(ctx: CanvasRenderingContext2D, y: number) {
  const count = 22;
  const step = WIDTH / (count - 0.4);
  ctx.save();
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    ctx.moveTo(i * step + 3.5, y);
    ctx.lineTo((i + 0.6) * step - 3.5, y);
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
