import { describe, expect, test } from "vitest";
import { ORDER_NUMBER, REQUEST_NUMBER, recordNumber, tabSearch, withRecord } from "./split";

describe("the split view's address", () => {
  test("opens, changes and closes a record without touching the list's own query", () => {
    const list = "q=salma&f=stage:open&sort=-due";
    const open = withRecord(list, "C-2026-0301");
    expect(new URLSearchParams(open).get("fiche")).toBe("C-2026-0301");
    expect(new URLSearchParams(withRecord(open, "C-2026-0302")).getAll("fiche")).toEqual(["C-2026-0302"]);
    expect(Object.fromEntries(new URLSearchParams(withRecord(open, null)))).toEqual({ q: "salma", f: "stage:open", sort: "-due" });
    expect(withRecord("fiche=C-2026-0301", null)).toBe("");
  });

  test("the next record never opens on the last one's tab", () => {
    expect(withRecord("fiche=C-2026-0301&onglet=livraison", "C-2026-0302")).toBe("?fiche=C-2026-0302");
  });

  test("a tab keeps the list in the pane, and is the old address on the record's own page", () => {
    expect(tabSearch("q=a&fiche=C-2026-0301", "livraison", true)).toBe("?q=a&fiche=C-2026-0301&onglet=livraison");
    expect(tabSearch("anything=1", "livraison", false)).toBe("?tab=livraison");
  });

  test("only the records a pane can show", () => {
    expect(recordNumber("/admin/orders/C-2026-0301?x=1#y", ORDER_NUMBER)).toBe("C-2026-0301");
    expect(recordNumber("/admin/commandes/ABC123", ORDER_NUMBER)).toBeNull();
    expect(recordNumber("/admin/requests/D-2026-0001", REQUEST_NUMBER)).toBe("D-2026-0001");
    expect(recordNumber(null, ORDER_NUMBER)).toBeNull();
  });
});
