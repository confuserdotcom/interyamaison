/**
 * A CSV file the atelier opens in Excel or Numbers (CON-92). Semicolons and a BOM, because a French
 * Excel reads commas as decimals and guesses the wrong encoding without the BOM.
 */
type Cell = string | number | null | undefined;

// a cell a spreadsheet would run as a formula gets a leading quote; "+212…" and "-120" stay as they are
const FORMULA = /^[=@\t\r]|^[+-](?![\d\s.,]*$)/;

function cell(v: Cell): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (typeof v === "string" && FORMULA.test(s)) s = `'${s}`;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: readonly string[], rows: readonly (readonly Cell[])[]): string {
  return "﻿" + [headers, ...rows].map((r) => r.map(cell).join(";") + "\r\n").join("");
}
