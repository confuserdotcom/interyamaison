import { describe, expect, test } from "vitest";
import { type InvoicePdfData, invoicePdf } from "./invoice";

const d: InvoicePdfData = {
  number: "F-2027-0001", kind: "invoice", lang: "fr", issuedOn: "2027-01-12", orderNumber: "C-2027-0004",
  seller: { name: "Interya Maison SARL", form: "SARL au capital de 100 000 MAD", address: "Bd Mbarek Bekkay, Oujda", ice: "001234567000089",
    if: "12345678", rc: "4567 Oujda", patente: "45678901", footer: "RIB 000 000 0000000000000000 00", trade: "Interya", phones: ["+212 713-520615"], email: "contact@example.com" },
  buyer: { name: "Société Y", address: "Zone industrielle, Oujda", ice: "009876543000012" },
  lines: [
    { position: 1, label: "Miroir sur mesure, forme arche", detail: "80 × 160 cm", qty: 2, unit_ht_c: 200000, discount_ht_c: 16667, vat_bp: 2000, ht_c: 383333, vat_c: 76667, ttc_c: 460000 },
    { position: 2, label: "Livraison Oujda", detail: null, qty: 1, unit_ht_c: 12500, discount_ht_c: 0, vat_bp: 2000, ht_c: 12500, vat_c: 2500, ttc_c: 15000 },
  ],
  ht_c: 395833, vat_c: 79167, ttc_c: 475000, paid_c: 237500,
};

describe("invoicePdf", () => {
  test("makes an invoice, a payment invoice and a credit note, in French and English", async () => {
    for (const x of [d, { ...d, lang: "en" }, { ...d, method: "transfer" },
      { ...d, kind: "credit" as const, number: "AV-2027-0001", credits: { number: "F-2027-0001", issuedOn: "2027-01-12" }, reason: "Erreur d'adresse" }]) {
      const b = await invoicePdf(x);
      expect(b.subarray(0, 5).toString()).toBe("%PDF-");
      expect(b.length).toBeGreaterThan(5000);
    }
  }, 30_000);
});
