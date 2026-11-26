// CSV for the accountant: opens straight in French Excel (semicolons, a byte-order mark
// so accents survive, a comma before decimals). Money goes out in dirhams, not centimes.

export type Cell = string | number | null | undefined;

/** one value, quoted when it holds a separator, a quote or a line break; formulas defused */
export function cell(v: Cell): string {
  if (v == null) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v).replace(".", ",") : "";
  // a cell starting like a formula would run in Excel: a leading quote keeps it text
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** centimes as dirhams, a number Excel can add up: 255050 gives 2550,5 */
export const dirhams = (c: number | null | undefined) => (c == null ? null : c / 100);

/** a table: a header row then the rows, CRLF line ends as Excel writes them */
export function toCsv(head: string[], rows: Cell[][]): string {
  return [head, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
}

/** several titled tables in one file, a blank line between them */
export function csvFile(parts: { title: string; head: string[]; rows: Cell[][] }[]): string {
  return "﻿" + parts.map((p) => `${cell(p.title)}\r\n${toCsv(p.head, p.rows)}`).join("\r\n\r\n") + "\r\n";
}
