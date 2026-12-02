import { expect, test } from "vitest";
import { invoicesCsv, monthRange } from "./csv";

test("French CSV: BOM, semicolons, decimal commas, credit notes negative, formulas defused", () => {
  const csv = invoicesCsv([
    { number: "F-2026-0001", kind: "invoice", issued_on: "2026-12-02", order: "C-2026-0007", buyer: "Hôtel; Atlas", ice: "001234567000089", ht_c: 212500, vat_c: 42500, ttc_c: 255000, credits: null, reason: null },
    { number: "AV-2026-0001", kind: "credit", issued_on: "2026-12-03", order: "C-2026-0007", buyer: "=HYPERLINK(1)", ice: null, ht_c: 212500, vat_c: 42500, ttc_c: 255000, credits: "F-2026-0001", reason: "Erreur de nom" },
  ]);
  expect(csv.startsWith("﻿Numéro;Type;Date")).toBe(true);
  const [, a, b] = csv.split("\r\n");
  expect(a).toBe('F-2026-0001;Facture;02/12/2026;C-2026-0007;"Hôtel; Atlas";001234567000089;2125,00;425,00;2550,00;;');
  expect(b).toBe("AV-2026-0001;Avoir;03/12/2026;C-2026-0007;'=HYPERLINK(1);;-2125,00;-425,00;-2550,00;F-2026-0001;Erreur de nom");
});

test("monthRange knows month lengths and refuses junk", () => {
  expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29", month: "2028-02" });
  expect(monthRange("2026-12")?.to).toBe("2026-12-31");
  expect(monthRange("2026-13")).toBeNull();
  expect(monthRange("x")).toBeNull();
});
