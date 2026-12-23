import { describe, expect, test } from "vitest";
import { checkStock, parseLines, purchaseMessage, purchaseRefusal, purchaseTotal, remaining, toOrder } from "./purchase";

const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";

describe("parseLines", () => {
  test("reads quantities and prices in French or English notation, and skips empty rows", () => {
    expect(parseLines([
      { material: A, qty: "2,5", cost: "180,50" },
      { material: "", qty: "", cost: "" },
      { material: B, qty: "10", cost: "" },
    ])).toEqual({ lines: [{ material: A, qty: 2.5, cost_c: 18050 }, { material: B, qty: 10, cost_c: null }] });
  });
  test("refuses with the row: no material, no quantity, a bad price, the same material twice, nothing at all", () => {
    expect(parseLines([{ material: "", qty: "3", cost: "" }])).toMatchObject({ row: 0 });
    expect(parseLines([{ material: A, qty: "0", cost: "" }])).toMatchObject({ row: 0 });
    expect(parseLines([{ material: A, qty: "abc", cost: "" }])).toMatchObject({ row: 0 });
    expect(parseLines([{ material: A, qty: "1", cost: "cher" }])).toMatchObject({ row: 0 });
    expect(parseLines([{ material: A, qty: "1", cost: "" }, { material: A, qty: "2", cost: "" }])).toMatchObject({ row: 1 });
    expect(parseLines([{ material: "", qty: "", cost: "" }])).toEqual({ error: "Ajoutez au moins une ligne." });
  });
});

describe("toOrder", () => {
  test("back up to twice the minimum; pieces round up to whole, metres to the half", () => {
    expect(toOrder({ available: 1, min_qty: 5, unit: "piece" })).toBe(9);
    expect(toOrder({ available: 0.3, min_qty: 2, unit: "m2" })).toBe(4);
    expect(toOrder({ available: 2.2, min_qty: 2, unit: "m" })).toBe(2);
    expect(toOrder({ available: -3, min_qty: 2, unit: "piece" })).toBe(7);
    expect(toOrder({ available: 10, min_qty: 2, unit: "piece" })).toBe(0);
  });
});

test("purchaseTotal adds priced lines and counts the rest", () => {
  expect(purchaseTotal([{ qty: 2.5, unit_cost_c: 18050 }, { qty: 10, unit_cost_c: null }, { qty: 3, unit_cost_c: 100 }])).toEqual({ total_c: 45425, unpriced: 1 });
});

test("remaining never goes below zero", () => {
  expect(remaining({ qty: 10, received_qty: 4.2 })).toBe(5.8);
  expect(remaining({ qty: 10, received_qty: 12 })).toBe(0);
});

test("purchaseMessage lists quantities in words, without prices", () => {
  const m = purchaseMessage({
    number: "BC-2026-0003", supplier: "Miroiterie du Nord", atelier: "Interya", expectedOn: "2026-12-01", note: "Livrer le matin.",
    lines: [{ name: "Verre clair 4 mm", qty: 12.5, unit: "m2" }, { name: "Driver 24 V", qty: 3, unit: "piece" }],
  });
  expect(m.subject).toBe("Bon de commande BC-2026-0003 - Interya");
  expect(m.text).toContain("- Verre clair 4 mm : 12,5 m²");
  expect(m.text).toContain("- Driver 24 V : 3 pièces");
  expect(m.text).toContain("Livraison souhaitée le 01/12/2026.");
  expect(m.text).not.toMatch(/MAD|\bDH\b/);
});

test("every refusal the database can send has words", () => {
  for (const c of ["manager_only", "stale", "supplier_needed", "lines_needed", "bad_lines", "bad_qty", "bad_cost", "not_draft", "purchase_closed", "nothing_received", "reason_needed", "nothing_counted", "not_found", "bad_purchase"]) {
    expect(purchaseRefusal({ message: c })).not.toBe(purchaseRefusal({ message: "??" }));
  }
});

describe("checkStock", () => {
  const rows = [
    { kind: "glass", variant: "clear", name: "Verre clair", unit: "m2" as const, available: 3, lead_days: 4, supplier_name: "Nord" },
    { kind: "frame", variant: "brass", name: "Laiton", unit: "m" as const, available: 1, lead_days: 12, supplier_name: "Sud" },
    { kind: "driver", variant: null, name: "Driver", unit: "piece" as const, available: -1, lead_days: null, supplier_name: null },
  ];
  test("enough when every need has a material with that much free", () => {
    expect(checkStock([{ kind: "glass", variant: "clear", qty: 2 }], rows)).toEqual({ enough: true, gaps: [], leadDays: null, unknown: 0 });
  });
  test("short, missing and overbooked materials are gaps; the longest known supplier delay is the lead time", () => {
    const r = checkStock([
      { kind: "glass", variant: "clear", qty: 2 },
      { kind: "frame", variant: "brass", qty: 3.4 },
      { kind: "led", variant: null, qty: 2 },
      { kind: "driver", variant: null, qty: 1 },
    ], rows);
    expect(r.enough).toBe(false);
    expect(r.gaps.map((g) => [g.need.kind, g.short])).toEqual([["frame", 2.4], ["led", 2], ["driver", 1]]);
    expect(r.leadDays).toBe(12);
    expect(r.unknown).toBe(2);
  });
  test("variants match exactly: bronze glass is not clear glass", () => {
    expect(checkStock([{ kind: "glass", variant: "bronze", qty: 1 }], rows).gaps[0].material).toBeNull();
  });
});
