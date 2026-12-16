import { describe, expect, it } from "vitest";
import { hits, plain, slugKey } from "./search";

describe("typed text in list views (CON-173)", () => {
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
  it("finds part of a text, or a phone typed any way, but not a short number in a phone", () => {
    expect(hits("SALMA", ["Salma Berrada", null])).toBe(true);
    expect(hits("0661 23 45", ["Salma"], "+212 661-234567")).toBe(true);
    expect(hits("661", ["Salma"], "+212661234567")).toBe(false);
    expect(hits("  ", [])).toBe(true);
    expect(hits("omar", ["Salma"], null)).toBe(false);
  });
});
