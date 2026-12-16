import { describe, expect, it } from "vitest";
import { parseView } from "@/lib/admin/views/query";
import { groupMaterials, legacyStockQuery, type MaterialRow, selectMaterials, stockView, supplierOptions, toMaterial } from "./view";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const row = (id: string, p: Partial<MaterialRow> = {}): MaterialRow => ({
  id, name: id, kind: "glass", variant: null, unit: "m2", min_qty: 0, reserved: 0, available: 10, low: false, active: true, version: 1,
  supplier_id: null, supplier_name: null, ...p,
});
const all = [
  row("Verre clair", { available: 3, min_qty: 5, low: true, supplier_id: A, supplier_name: "Miroiterie Oujda" }),
  row("Verre bronze", { available: 12, supplier_id: A, supplier_name: "Miroiterie Oujda" }),
  row("Profilé laiton", { kind: "frame", unit: "m", available: 2, min_qty: 6, low: true, supplier_id: B, supplier_name: "Atlas Alu" }),
  row("Vis", { kind: "fixing", unit: "piece", available: 200 }),
  row("Vieux verre", { active: false, available: 0 }),
].map(toMaterial);
const q = (s: string) => parseView(stockView, new URLSearchParams(s));
const names = (s: string, keep?: string) => selectMaterials(all, q(s), keep).map((m) => m.name);
const groups = (s: string) => groupMaterials(selectMaterials(all, q(s)), q(s).group).map((g) => [g.key, g.rows.length]);

describe("the stock list's filters", () => {
  it("shows what is in use, by name, and archived ones only when asked", () => {
    expect(names("")).toEqual(["Profilé laiton", "Verre bronze", "Verre clair", "Vis"]);
    expect(names("f=level:archived")).toEqual(["Vieux verre"]);
    expect(names("f=kind:frame,level:archived")).toEqual([]);
  });
  it("finds what is below the reorder level, by kind, by supplier", () => {
    expect(names("f=level:low")).toEqual(["Profilé laiton", "Verre clair"]);
    expect(names("f=kind:glass,kind:fixing")).toEqual(["Verre bronze", "Verre clair", "Vis"]);
    expect(names(`f=supplier:${A}`)).toEqual(["Verre bronze", "Verre clair"]);
    expect(names(`f=supplier:${A},level:low`)).toEqual(["Verre clair"]);
    expect(names("f=supplier:none")).toEqual(["Vis"]);
  });
  it("drops a supplier that is not an id", () => expect(q("f=supplier:x").f).toEqual({}));
  it("searches the name and the supplier, whatever the accents", () => {
    expect(names("q=profile")).toEqual(["Profilé laiton"]);
    expect(names("q=miroiterie")).toEqual(["Verre bronze", "Verre clair"]);
  });
  it("keeps the material just moved in view, although it left the filter", () => {
    expect(names("f=level:low", "Verre bronze")).toEqual(["Profilé laiton", "Verre bronze", "Verre clair"]);
  });
});

describe("the stock list's order and sections", () => {
  it("sorts by quantity left, both ways", () => {
    expect(names("sort=left")).toEqual(["Profilé laiton", "Verre clair", "Verre bronze", "Vis"]);
    expect(names("sort=-left")[0]).toBe("Vis");
    expect(names("sort=-name")[0]).toBe("Vis");
  });
  it("puts what is to order first by default", () => {
    expect(groups("")).toEqual([["low", 2], ["ok", 2]]);
  });
  it("groups by kind in the kinds' order, by supplier by name with none last, or not at all", () => {
    expect(groups("group=kind")).toEqual([["glass", 2], ["frame", 1], ["fixing", 1]]);
    expect(groups("group=supplier")).toEqual([[B, 1], [A, 2], ["none", 1]]);
    expect(groups("group=")).toEqual([["all", 4]]);
  });
  it("lists each supplier once, by name", () => {
    expect(supplierOptions(all).map((s) => s.label)).toEqual(["Atlas Alu", "Miroiterie Oujda"]);
  });
});

describe("old stock links", () => {
  it("become the same filters", () => {
    expect(legacyStockQuery({ tab: "low" })).toBe("f=level%3Alow");
    expect(legacyStockQuery({ tab: "archived" })).toBe("f=level%3Aarchived");
    expect(legacyStockQuery({ archives: "1" })).toBe("f=level%3Aarchived");
    expect(legacyStockQuery({ tab: "low", type: "glass", q: "clair" })).toBe("q=clair&f=kind%3Aglass%2Clevel%3Alow");
  });
  it("fall back to the whole list, and leave a new address alone", () => {
    expect(legacyStockQuery({ tab: "all" })).toBe("");
    expect(legacyStockQuery({ tab: "x", type: "x", after: "abc" })).toBe("");
    expect(legacyStockQuery({ q: "verre", f: "level:low" })).toBeNull();
  });
});
