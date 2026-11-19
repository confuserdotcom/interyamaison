import { describe, expect, test } from "vitest";
import { type PurchasePdfData, purchasePdf, purchasePdfName } from "./purchase";

const d: PurchasePdfData = {
  number: "BC-2026-0003", issuedOn: "2026-11-19", expectedOn: "2026-12-01", note: "Livrer le matin, avant 11 h.",
  supplier: { name: "Miroiterie du Nord", phone: "+212 600 000 000", email: "contact@nord.test" },
  lines: [
    { name: "Verre clair 4 mm", qty: 12.5, unit: "m2", unit_cost_c: 18050 },
    { name: "Driver 24 V", qty: 3, unit: "piece", unit_cost_c: null },
  ],
  atelier: { name: "Interya", street: "Bd Mohammed V", city: "Oujda", phones: ["+212 713-520615"], email: "atelier@interya.test" },
};

describe("purchasePdf", () => {
  test("with prices, and quantities only", async () => {
    for (const x of [d, { ...d, note: null, expectedOn: null, lines: d.lines.map((l) => ({ ...l, unit_cost_c: null })) }]) {
      const b = await purchasePdf(x);
      expect(b.subarray(0, 5).toString()).toBe("%PDF-");
      expect(b.length).toBeGreaterThan(5000);
    }
  }, 30_000);
  test("file name", () => expect(purchasePdfName("BC-2026-0003")).toBe("Bon-de-commande-BC-2026-0003.pdf"));
});
