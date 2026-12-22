import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HISTORY_COLS, RECORD, VIAS, VIA_HEADER, VIA_TAG, recordHref, recordName, type HistoryRow } from "./history";

const dir = "supabase/migrations";
const sql = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n");
const row = (r: Partial<HistoryRow>): HistoryRow => ({ id: 1, at: "2026-12-22T10:00:00Z", actor: null, table_name: "orders", row_id: "abc", action: "update", via: "screen", ...r });

describe("the history's words", () => {
  it("names every table the database keeps a history of", () => {
    const tables = [...sql.matchAll(/create trigger \w+ after [^;]*? on public\.(\w+)[^;]*?execute function public\.log_activity/g)].map((m) => m[1]);
    expect(tables.length).toBeGreaterThan(30);
    expect([...new Set(tables)].filter((t) => !RECORD[t])).toEqual([]);
  });
  it("knows the same ways as the database, and tags all but the screen", () => {
    const known = /activity_via_known check \(via in \(([^)]*)\)/.exec(sql)![1].match(/\w+/g);
    expect(known).toEqual([...VIAS]);
    expect(sql).toContain(`'${VIA_HEADER}'`);
    expect(VIAS.filter((v) => !VIA_TAG[v])).toEqual(["screen"]);
  });
  it("reads names only, never the whole record", () => {
    expect(HISTORY_COLS).toContain("after_number:after->>number");
    expect(HISTORY_COLS.split(", ")).not.toContain("after");
    expect(HISTORY_COLS.split(", ")).not.toContain("before");
  });
});

describe("the record behind a change", () => {
  it("is named by its number, then its name, then what it was before a deletion", () => {
    expect(recordName(row({ after_number: "C-2026-0012", after_name: "x" }))).toBe("C-2026-0012");
    expect(recordName(row({ after_name: " Salma " }))).toBe("Salma");
    expect(recordName(row({ action: "delete", before_name: "Verre 4 mm" }))).toBe("Verre 4 mm");
    expect(recordName(row({}))).toBe("");
  });
  it("opens on its page, unless it has none or is gone", () => {
    expect(recordHref(row({ after_number: "C-2026-0012" }))).toBe("/admin/orders/C-2026-0012");
    expect(recordHref(row({ table_name: "clients" }))).toBe("/admin/clients/abc");
    expect(recordHref(row({ table_name: "clients", action: "delete" }))).toBeNull();
    expect(recordHref(row({ table_name: "orders" }))).toBeNull();
    expect(recordHref(row({ table_name: "promotions" }))).toBeNull();
  });
});
