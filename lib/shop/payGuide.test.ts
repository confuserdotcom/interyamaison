import { describe, expect, it } from "vitest";
import { payDetailsReady, payGuide, takesReceipt } from "./payGuide";
import { DEFAULT_SETTINGS, paymentIds } from "./settings";

describe("how to pay (CON-298)", () => {
  for (const id of paymentIds) for (const lang of ["fr", "en"] as const) {
    it(`${id} ${lang}: at least three steps, with the amount and the number once there are any`, () => {
      const bare = payGuide(id, lang, { callbackHours: 2 });
      expect(bare.length).toBeGreaterThanOrEqual(3);
      expect(bare.join(" ")).not.toMatch(/undefined|null/);
      const full = payGuide(id, lang, { amount: "900 DH", ref: "INT-ABCDEFGH23", to: "Salma Benali", callbackHours: 2 }).join(" ");
      if (id !== "card" && id !== "paypal") expect(full).toContain("900 DH");
      if (["transfer", "paypal", "showroom"].includes(id)) expect(full).toContain("INT-ABCDEFGH23");
      if (["cashplus", "wafacash"].includes(id)) expect(full).toContain("Salma Benali");
    });
  }

  it("asks for a receipt only where no bank tells us", () => {
    expect(paymentIds.filter(takesReceipt)).toEqual(["transfer", "cashplus", "wafacash"]);
  });

  it("never shows the stand-in bank details the settings start with", () => {
    expect(payDetailsReady("transfer", DEFAULT_SETTINGS)).toBe(false);
    expect(payDetailsReady("cashplus", DEFAULT_SETTINGS)).toBe(false);
    expect(payDetailsReady("cod", DEFAULT_SETTINGS)).toBe(true);
    const bank = { ...DEFAULT_SETTINGS.bank, holder: "INTERYA SARL", rib: "011 570 0000012345678901 23" };
    expect(payDetailsReady("transfer", { bank, transfer: DEFAULT_SETTINGS.transfer })).toBe(true);
    expect(payDetailsReady("wafacash", { bank, transfer: { name: "Salma Benali", cin: "", city: "Oujda" } })).toBe(true);
  });
});
