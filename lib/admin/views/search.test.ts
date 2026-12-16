import { describe, expect, it } from "vitest";
import { hits, plain, slugKey } from "./search";

describe("typed text in list views (CON-173, CON-175)", () => {
  it("folds accents and case", () => expect(plain("Aïcha ÉLITE")).toBe("aicha elite"));
  it("makes one value of a name typed two ways", () => {
    expect(slugKey("CTM  Messagerie")).toBe("ctm-messagerie");
    expect(slugKey(" ctm messagerie. ")).toBe("ctm-messagerie");
  });
  it("keeps other scripts and drops what parts the address", () => {
    expect(slugKey("وجدة")).toBe("وجدة");
    expect(slugKey("a:b,c")).toBe("a-b-c");
    expect(slugKey("…")).toBe("");
    expect(slugKey("x".repeat(90))).toHaveLength(58);
  });
});

describe("hits", () => {
  it("finds words whatever the accents, the case and the spaces, and everything when nothing is typed", () => {
    expect(hits("SALMA", ["Salma Berrada", null])).toBe(true);
    expect(hits("leila", ["Leïla Amrani"])).toBe(true);
    expect(hits("salma  berrada ", ["Salma Berrada"])).toBe(true);
    expect(hits("salma berrada", ["Salma  Berrada"])).toBe(true);
    expect(hits("  ", [])).toBe(true);
    expect(hits("karim", ["Leïla", null, undefined])).toBe(false);
    expect(hits("omar", ["Salma"], null)).toBe(false);
  });
  it("finds a phone typed any way, whichever way it was stored", () => {
    for (const q of ["0661 23 45", "+212661", "00212 661 23", "661234567", "6123", "(0661) 23.45"]) expect(hits(q, [], "+212661234567"), q).toBe(true);
    expect(hits("0661 23 45", ["Salma"], "+212 661-234567")).toBe(true);
    // a supplier's phone is free text, often written the local way
    expect(hits("+2125366", [], "0536 68 12 34")).toBe(true);
    expect(hits("00212 536 68", [], "0536 68 12 34")).toBe(true);
  });
  it("does not match every phone on a few digits", () => {
    expect(hits("661", ["Salma"], "+212661234567")).toBe(false);
    expect(hits("061", [], "+212661234567")).toBe(false);
    expect(hits("2126", [], "0536681234")).toBe(false);
    expect(hits("D-2026-0661", ["D-2026-0001"], "+212661234567")).toBe(false);
    // a number's zeros are not digits of a phone: "0002" must not find +212 661 00 02 34
    expect(hits("0002", ["D-2026-0001"], "+212661000234")).toBe(false);
  });
});
