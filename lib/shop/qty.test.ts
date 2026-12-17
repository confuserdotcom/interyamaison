import { describe, expect, it } from "vitest";
import { MAX_QTY, readQty } from "./qty";

describe("a typed quantity (CON-290)", () => {
  it("reads a number, spaces and stray letters aside", () => {
    expect(readQty("7")).toEqual({ qty: 7, over: false });
    expect(readQty(" 12x")).toEqual({ qty: 12, over: false });
    expect(readQty(String(MAX_QTY))).toEqual({ qty: MAX_QTY, over: false });
  });
  it("is not a quantity yet when empty, zero or words", () => {
    for (const raw of ["", "0", "00", "abc"]) expect(readQty(raw)).toEqual({ qty: null, over: false });
  });
  it("stops at the most and says so", () => {
    expect(readQty(String(MAX_QTY + 1))).toEqual({ qty: MAX_QTY, over: true });
    expect(readQty("999")).toEqual({ qty: MAX_QTY, over: true });
  });
});
