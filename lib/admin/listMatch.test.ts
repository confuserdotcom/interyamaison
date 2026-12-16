import { describe, expect, it } from "vitest";
import { matchesSearch } from "./listMatch";

describe("matchesSearch", () => {
  it("finds words whatever the accents and the case, and everything when nothing is typed", () => {
    expect(matchesSearch("leila", ["Leïla Amrani"])).toBe(true);
    expect(matchesSearch("  ", ["x"])).toBe(true);
    expect(matchesSearch("karim", ["Leïla", null, undefined])).toBe(false);
  });
  it("finds a phone typed any way", () => {
    for (const q of ["0661 23 45", "+212661", "00212 661 23", "661234567", "6123"]) expect(matchesSearch(q, [], "+212661234567"), q).toBe(true);
    expect(matchesSearch("+2125366", [], "0536 68 12 34")).toBe(true);
  });
  it("does not match every phone on a few digits", () => {
    expect(matchesSearch("061", [], "+212661234567")).toBe(false);
    expect(matchesSearch("2126", [], "0536681234")).toBe(false);
    expect(matchesSearch("D-2026-0661", ["D-2026-0001"], "+212661234567")).toBe(false);
  });
});
