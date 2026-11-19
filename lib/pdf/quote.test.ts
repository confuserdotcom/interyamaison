import { readdirSync } from "node:fs";
import path from "node:path";
import * as fontkit from "fontkit";
import { describe, expect, test } from "vitest";
import { formatMAD } from "@/lib/money";
import { quotePdfName } from "./names";
import { type QuotePdfData, quotePdf } from "./quote";

const d: QuotePdfData = {
  number: "DV-2026-0007", lang: "fr", issuedOn: "2026-11-18", validUntil: "2026-12-18", leadTime: "3 à 4 semaines",
  note: "Pose comprise à Oujda.", depositPct: 50,
  lines: [
    { kind: "item", label: "Miroir sur mesure, forme arche", detail: "Dimensions : 80 × 160 cm\nCadre : Laiton brossé", qty: 2, unit_c: 240000, discount_c: 20000 },
    { kind: "delivery", label: "Livraison Oujda", detail: null, qty: 1, unit_c: 15000, discount_c: 0 },
  ],
  client: { name: "Salma Benali", phone: "+212 600-000000", email: "salma@example.com", city: "Oujda" },
  atelier: { name: "Interya", street: "Bd Mbarek Bekkay", city: "Oujda", phones: ["+212 713-520615"], email: "contact@example.com" },
};

describe("quotePdf", () => {
  test("makes a PDF in French and in English", async () => {
    for (const lang of ["fr", "en"]) {
      const b = await quotePdf({ ...d, lang });
      expect(b.subarray(0, 5).toString()).toBe("%PDF-");
      expect(b.length).toBeGreaterThan(5000);
    }
  }, 30_000);

  test("names the file after the quote", () => {
    expect(quotePdfName("DV-2026-0007", "fr")).toBe("Devis-DV-2026-0007.pdf");
    expect(quotePdfName("DV-2026-0007", "en")).toBe("Quote-DV-2026-0007.pdf");
  });

  test("every font carries the characters a quote uses", () => {
    const used = `${formatMAD(-123456789)} × « » é è à ç ô ù É À ' ’ – — … % ≈ m² ${"àâäéèêëîïôöùûüç"}`;
    const dir = path.join(process.cwd(), "lib/pdf/fonts");
    for (const f of readdirSync(dir)) {
      const font = fontkit.openSync(path.join(dir, f));
      const missing = [...new Set(used)].filter((ch) => ch.trim() && !font.hasGlyphForCodePoint(ch.codePointAt(0)!));
      expect({ f, missing }).toEqual({ f, missing: [] });
    }
  });
});
