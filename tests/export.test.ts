import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { exportFile, exportName, inScope, monthsIn, toCsv, toXlsx } from "@/lib/export";
import type { ExpenseItem } from "@/server/queries";

const item = (over: Partial<ExpenseItem>): ExpenseItem => ({ id: "x", amountCents: 18500, category: "food", note: "", tag: "", occurredOn: "2026-12-14", ...over });
// Newest first, as the server lists them.
const items = [
  item({ note: "Lunch, with \"Ana\"" }),
  item({ note: "Van", category: "transport", amountCents: 95005, tag: "Siargao trip", occurredOn: "2026-12-01" }),
  item({ note: "Piña", tag: "siargao trip", occurredOn: "2026-11-30" }),
];

describe("export", () => {
  it("picks everything, a month or a tag, oldest first", () => {
    expect(inScope(items, "all").map((e) => e.occurredOn)).toEqual(["2026-11-30", "2026-12-01", "2026-12-14"]);
    expect(inScope(items, { month: "2026-12" }).map((e) => e.note)).toEqual(["Van", "Lunch, with \"Ana\""]);
    expect(inScope(items, { tag: "Siargao trip" }).map((e) => e.note)).toEqual(["Piña", "Van"]);
    expect(monthsIn(items)).toEqual(["2026-12", "2026-11"]);
  });

  it("writes CSV that spreadsheets read, with quotes and commas intact", () => {
    expect(toCsv(inScope(items, "all"))).toBe(
      "\uFEFFDate,Amount (PHP),Category,Note,Tag\r\n" +
        "2026-11-30,185.00,Food,Piña,siargao trip\r\n" +
        "2026-12-01,950.05,Transport,Van,Siargao trip\r\n" +
        '2026-12-14,185.00,Food,"Lunch, with ""Ana""",\r\n',
    );
    expect(toCsv([item({ note: "two\nlines" })])).toContain('"two\nlines"');
  });

  it("writes an Excel workbook with real numbers and dates, and category totals", async () => {
    const files = unzipSync(new Uint8Array(await (await toXlsx([...items, item({ note: "=1+1 <b>&" })])).arrayBuffer()));
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain("<v>950.05</v>");
    expect(sheet).toContain("<v>46357</v>"); // 2026-12-01
    expect(sheet).not.toContain("<f>"); // a note starting with "=" stays text
    expect(strFromU8(files["xl/worksheets/sheet2.xml"])).toContain("<v>1505.05</v>");
  });

  it("names the file after what's in it", async () => {
    expect(exportName("all", "csv", "2026-12-23")).toBe("magkano-all-2026-12-23.csv");
    expect(exportName({ month: "2026-12" }, "xlsx", "2026-12-23")).toBe("magkano-2026-12.xlsx");
    expect(exportName({ tag: "Siargao / trip!" }, "csv", "2026-12-23")).toBe("magkano-siargao-trip.csv");
    expect(exportName({ tag: "🏝️" }, "csv", "2026-12-23")).toMatch(/^magkano-.+\.csv$/);
    expect((await exportFile(items, "all", "csv", "2026-12-23")).type).toBe("text/csv");
  });
});
