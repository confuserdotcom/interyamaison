import { describe, expect, test } from "vitest";
import { refusal } from "./labels";
import { type Line, designLine, parseLines, quoteSums, totals } from "./lines";
import { payLinkMessage, paymentReminder, quoteMessage } from "./message";
import { formatMAD } from "@/lib/money";

const L = (x: object) => JSON.stringify(x);
const MIRROR: Line = { kind: "item", label: "Miroir arche sur mesure", detail: "Dimensions : 80 × 160 cm", qty: 1, unit_c: 240000, discount_c: 20000 };
const DELIVERY: Line = { kind: "delivery", label: "Livraison Oujda", detail: null, qty: 1, unit_c: 15000, discount_c: 0 };

describe("parseLines", () => {
  test("reads typed amounts as centimes and drops rows with nothing typed", () => {
    const r = parseLines(L([
      { kind: "item", label: " Miroir ", detail: "", qty: "2", price: "2 400", discount: "" },
      { kind: "delivery", label: "Livraison", qty: "", price: "150,50" },
      { label: "", price: "", detail: "" },
    ]));
    expect(r).toEqual({ lines: [
      { kind: "item", label: "Miroir", detail: null, qty: 2, unit_c: 240000, discount_c: 0 },
      { kind: "delivery", label: "Livraison", detail: null, qty: 1, unit_c: 15050, discount_c: 0 },
    ] });
  });

  test("names the line that is wrong", () => {
    expect(parseLines(L([{ label: "A", price: "10" }, { label: "", price: "5" }]))).toMatchObject({ line: 2, error: expect.stringContaining("Ligne 2") });
    expect(parseLines(L([{ label: "A", price: "dix" }]))).toMatchObject({ line: 1, field: "price", error: expect.stringContaining("prix") });
    // the editor outlines the discount, not the price beside it
    expect(parseLines(L([{ label: "A", price: "10", discount: "10%" }]))).toMatchObject({ line: 1, field: "discount" });
    expect(parseLines(L([{ label: "A", price: "10", qty: "1,5" }]))).toMatchObject({ error: expect.stringContaining("quantité") });
    expect(parseLines(L([{ label: "A", price: "10", qty: "2", discount: "21" }]))).toMatchObject({ error: expect.stringContaining("remise") });
  });

  test("keeps a real line id and a design, drops anything else", () => {
    const id = "6f1c2c1e-1b7a-4c33-9d36-0f3a2e7b9a10";
    const r = parseLines(L([{ id, label: "A", price: "1", kind: "hack", design: { v: 1 } }, { id: "1; drop", label: "B", price: "1" }]));
    expect(r).toEqual({ lines: [
      { id, kind: "item", label: "A", detail: null, qty: 1, unit_c: 100, discount_c: 0, design: { v: 1 } },
      { kind: "item", label: "B", detail: null, qty: 1, unit_c: 100, discount_c: 0 },
    ] });
  });

  test("refuses what isn't a list", () => {
    expect(parseLines("{")).toHaveProperty("error");
    expect(parseLines("{}")).toHaveProperty("error");
  });
});

describe("totals", () => {
  test("adds lines after their discount and splits items from fees", () => {
    expect(totals([MIRROR, DELIVERY], 50)).toEqual({ total: 235000, items: 220000, fees: 15000, deposit: 117500 });
  });
});

describe("designLine", () => {
  test("names the line after the shape, uses the count as quantity, keeps the client's words", () => {
    const rows: [string, string][] = [["Forme", "Arche"], ["Dimensions", "80 × 160 cm"], ["Cadre", "Laiton brossé, classique"],
      ["Nombre de miroirs", "2"], ["Pièce", "Salon"], ["Surface de verre", "1,21 m²"], ["Poids total", "≈ 21 kg"]];
    expect(designLine(rows, { v: 1 }, 2)).toEqual({
      kind: "item", label: "Miroir sur mesure, forme arche", detail: "Dimensions : 80 × 160 cm\nCadre : Laiton brossé, classique",
      qty: 2, unit_c: 0, discount_c: 0, design: { v: 1 },
    });
  });
});

describe("quoteMessage", () => {
  const q = { number: "DV-2026-0007", lang: "fr", client: "Salma Benali", atelier: "Interya", lines: [MIRROR, DELIVERY], depositPct: 50, leadTime: "3 à 4 semaines", validUntil: "2026-12-18", note: null };

  test("lists each line, the total, the deposit, the lead time and the validity", () => {
    const { subject, text } = quoteMessage(q);
    expect(subject).toBe("Votre devis DV-2026-0007");
    expect(text).toContain("Bonjour Salma,");
    expect(text).toContain(`• Miroir arche sur mesure : ${formatMAD(220000)}`);
    expect(text).toContain(`(remise ${formatMAD(20000)})`);
    expect(text).toContain("  Dimensions : 80 × 160 cm");
    expect(text).toContain(`Total : ${formatMAD(235000)}`);
    expect(text).toContain(`Acompte à la commande : ${formatMAD(117500)} (50 %)`);
    expect(text).toContain("Délai : 3 à 4 semaines");
    expect(text).toContain("Valable jusqu'au 18/12/2026");
  });

  test("in English for an English-speaking client, without a deposit line at 0 %", () => {
    const { text } = quoteMessage({ ...q, lang: "en", depositPct: 0 });
    expect(text).toContain("Here is your quote DV-2026-0007 from the Interya workshop:");
    expect(text).not.toContain("Deposit");
  });

  test("carries the client's page when there is one, before the signature", () => {
    const { text } = quoteMessage({ ...q, link: "https://x/suivi/abc" });
    expect(text).toContain("Vous pouvez aussi le consulter et le confirmer sur votre page :\nhttps://x/suivi/abc\n\nL'atelier Interya");
    expect(quoteMessage(q).text).not.toContain("votre page");
  });
});

describe("paymentReminder", () => {
  test("asks for the deposit first, then the balance", () => {
    const base = { lang: "fr", client: "Salma Benali", atelier: "Interya", number: "C-2026-0003", left: 235000 };
    expect(paymentReminder({ ...base, depositLeft: 117500 })).toContain(`l'acompte est de ${formatMAD(117500)}`);
    expect(paymentReminder({ ...base, depositLeft: 0 })).toContain(`il reste ${formatMAD(235000)} à régler`);
  });
});

describe("payLinkMessage", () => {
  test("names what is paid, the amount and the link, in the client's language", () => {
    const base = { client: "Salma Benali", atelier: "Interya", number: "C-2026-0003", amount: 127500, url: "https://x.test/payer/abc" };
    const fr = payLinkMessage({ ...base, lang: "fr", kind: "deposit" });
    expect(fr).toContain("Bonjour Salma");
    expect(fr).toContain(`payer l'acompte de votre commande C-2026-0003 par carte (${formatMAD(127500)})`);
    expect(fr.endsWith("\nhttps://x.test/payer/abc")).toBe(true);
    expect(payLinkMessage({ ...base, lang: "en", kind: "balance" })).toContain("pay the balance for your order C-2026-0003");
  });
});

describe("refusal", () => {
  test("turns the database's words into a sentence, with the amount when there is one", () => {
    expect(refusal({ message: "over_left" }, formatMAD, "127500")).toBe(`C'est plus que ce qui reste à payer (${formatMAD(127500)}).`);
    expect(refusal({ message: "stale" }, formatMAD)).toContain("Rechargez");
    expect(refusal({ message: "something else" }, formatMAD)).toContain("Réessayez");
    expect(refusal({ code: "23514", message: "violates check" }, formatMAD)).toContain("ligne");
  });
});

describe("a draft that saves itself (CON-184)", () => {
  test("keeps a line without a price yet, at 0, and names it", () => {
    const r = parseLines(L([{ label: "Miroir", price: "2 400" }, { label: "Pose", price: "" }]));
    expect(r).toMatchObject({ lines: [{ unit_c: 240000 }, { label: "Pose", unit_c: 0 }] });
    expect(quoteSums((r as { lines: Line[] }).lines, 50)).toEqual({ total: 240000, items: 240000, fees: 0, deposit: 120000, lines: [240000, 0], unpriced: ["Pose"] });
  });

  test("the amount of each line adds up to the total, discounts and fees included", () => {
    const r = parseLines(L([{ label: "A", price: "10,50", qty: "3", discount: "1,50" }, { label: "Livraison", kind: "delivery", price: "150" }])) as { lines: Line[] };
    const s = quoteSums(r.lines, 0);
    expect(s.lines).toEqual([3000, 15000]);
    expect(s).toMatchObject({ total: 18000, items: 3000, fees: 15000, deposit: 0 });
  });
});
