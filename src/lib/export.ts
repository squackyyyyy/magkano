import type { ExpenseItem } from "@/server/queries";
import { CATEGORY_LABELS } from "./categories";
import { CURRENCY } from "./currency";
import { monthOf } from "./month";
import { centsToInput } from "./present";
import { byCategory, sumCents } from "./summary";
import { sameTag } from "./tags";

/** Which expenses to export. */
export type Scope = "all" | { month: string } | { tag: string };
export type ExportFormat = "csv" | "xlsx";
/** The images are made in share-image.ts. */
export type FileType = ExportFormat | "png" | "jpg";

const HEADER = ["Date", `Amount (${CURRENCY})`, "Category", "Note", "Tag"];
const TYPES: Record<ExportFormat, string> = {
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** The matching expenses, oldest first. `items` are newest first, as the server lists them. */
export function inScope(items: ExpenseItem[], scope: Scope): ExpenseItem[] {
  const matches = (e: ExpenseItem) => scope === "all" || ("month" in scope ? monthOf(e.occurredOn) === scope.month : sameTag(e.tag, scope.tag));
  return items.filter(matches).reverse();
}

/** Every month with an expense, newest first. */
export const monthsIn = (items: ExpenseItem[]) => [...new Set(items.map((e) => monthOf(e.occurredOn)))].sort().reverse();

const csvField = (text: string) => (/[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

export function toCsv(items: ExpenseItem[]): string {
  const rows = items.map((e) => [e.occurredOn, centsToInput(e.amountCents), CATEGORY_LABELS[e.category], e.note, e.tag]);
  // The leading mark tells Excel it's UTF-8; without it "ñ" and "₱" come out garbled.
  return "\uFEFF" + [HEADER, ...rows].map((r) => r.map(csvField).join(",") + "\r\n").join("");
}

/** A workbook with real dates and numbers: every expense, then the total of each category. */
export async function toXlsx(items: ExpenseItem[]): Promise<Blob> {
  // Loaded only when someone exports to Excel.
  const { default: writeExcel } = await import("write-excel-file/universal-single-thread");
  const bold = (value: string) => ({ value, type: String, fontWeight: "bold" as const });
  const text = (value: string) => (value ? { value, type: String } : null);
  const money = (cents: number) => ({ value: cents / 100, type: Number, format: "#,##0.00" });
  return writeExcel([
    {
      sheet: "Expenses",
      stickyRowsCount: 1,
      columns: [{ width: 12 }, { width: 14 }, { width: 14 }, { width: 36 }, { width: 20 }],
      data: [
        HEADER.map(bold),
        ...items.map((e) => [
          { value: new Date(`${e.occurredOn}T00:00:00Z`), type: Date, format: "yyyy-mm-dd" },
          money(e.amountCents),
          text(CATEGORY_LABELS[e.category]),
          text(e.note),
          text(e.tag),
        ]),
      ],
    },
    {
      sheet: "By category",
      columns: [{ width: 14 }, { width: 14 }],
      data: [
        [bold("Category"), bold(HEADER[1])],
        ...byCategory(items).map((t) => [text(CATEGORY_LABELS[t.category]), money(t.cents)]),
        [bold("Total"), { ...money(sumCents(items)), fontWeight: "bold" as const }],
      ],
    },
  ]).toBlob();
}

export function exportName(scope: Scope, format: FileType, today: string): string {
  const slug = (tag: string) => tag.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "tag";
  const part = scope === "all" ? `all-${today}` : "month" in scope ? scope.month : slug(scope.tag);
  return `magkano-${part}.${format}`;
}

export async function exportFile(items: ExpenseItem[], scope: Scope, format: ExportFormat, today: string): Promise<File> {
  const chosen = inScope(items, scope);
  return new File([format === "csv" ? toCsv(chosen) : await toXlsx(chosen)], exportName(scope, format, today), { type: TYPES[format] });
}

/** Phones get the share sheet, computers a download. */
export const onPhone = () => window.matchMedia("(pointer: coarse)").matches;

/**
 * Hand the file over: the share sheet on a phone (an installed iPhone app has no download list, and
 * "Save to Files" is in there), a download elsewhere. Call it straight from the tap: the share sheet
 * only opens in answer to one.
 */
export async function handOver(file: File): Promise<"shared" | "downloaded" | "cancelled"> {
  const data = { files: [file] };
  if (onPhone() && navigator.canShare?.(data)) {
    try {
      await navigator.share(data);
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
      // Sharing isn't allowed here: download it.
    }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement("a"), { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "downloaded";
}
