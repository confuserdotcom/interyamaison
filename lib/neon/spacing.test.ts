import { describe, expect, it } from "vitest";
import { neonFonts } from "./fonts";
import { neonText } from "./spacing";

const K = "\u0640\u0640", T = "\u200A";

describe("neonText (CON-271)", () => {
  it("stretches the joins and opens a thin gap where letters do not join", () => {
    expect(neonText("ruqaa", "مرحبا")).toBe(`م${K}ر${T}ح${K}ب${K}ا`);
  });
  it("gives the words a little more room between them", () => {
    expect(neonText("ruqaa", "بي تي")).toBe(`ب${K}ي ${T}${T}ت${K}ي`);
  });
  it("never parts lam and alef, nor joins a hamza on the line", () => {
    expect(neonText("ruqaa", "سلام")).toBe(`س${K}لا${T}م`);
    expect(neonText("ruqaa", "شيء")).toBe(`ش${K}ي${T}ء`);
  });
  it("keeps a vowel mark on its letter", () => {
    expect(neonText("ruqaa", "حُب")).toBe(`حُ${K}ب`);
  });
  it("leaves Latin words, digits and every other lettering as they are", () => {
    expect(neonText("ruqaa", "Café24")).toBe("Café24");
    for (const f of neonFonts) if (f !== "ruqaa") expect(neonText(f, "مرحبا بكم")).toBe("مرحبا بكم");
  });
  it("only adds: taking the stretch and the gaps out gives the words back", () => {
    for (const t of ["قهوة الصفا", "رمضان كريم", "بيتي جميل", "عائلة فهيم"]) expect(neonText("ruqaa", t).replace(/[\u0640\u200A]/g, "")).toBe(t);
  });
});
