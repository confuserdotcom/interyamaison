import { describe, expect, it } from "vitest";
import { contactErrors, fieldOk, readReturning, returningJson } from "./checkoutFields";

describe("checkout fields, checked as the server checks them", () => {
  it("accepts what the server accepts", () => {
    expect(fieldOk("name", "Nadia")).toBe(true);
    expect(fieldOk("phone", "+212 6 12 34 56 78")).toBe(true);
    expect(fieldOk("phone", "06.12.34.56.78")).toBe(true);
    expect(fieldOk("city", "Oujda")).toBe(true);
    expect(fieldOk("email", "")).toBe(true);
    expect(fieldOk("email", "nadia@example.ma")).toBe(true);
    expect(fieldOk("address", "")).toBe(true);
  });
  it("refuses what the server refuses", () => {
    expect(fieldOk("name", " N ")).toBe(false);
    expect(fieldOk("phone", "0612")).toBe(false);
    expect(fieldOk("phone", "06 12 ab 56 78")).toBe(false);
    expect(fieldOk("city", "")).toBe(false);
    expect(fieldOk("email", "nadia@")).toBe(false);
    expect(fieldOk("address", "x".repeat(241))).toBe(false);
  });
  it("lists every field that is wrong, and only those", () => {
    expect(contactErrors({ name: "Nadia", phone: "0612345678", email: "", city: "Oujda", address: "" })).toEqual({});
    expect(contactErrors({ name: "", phone: "12", email: "a@", city: "Oujda", address: "" })).toEqual({ name: true, phone: true, email: true });
  });
});

describe("a returning client's details, kept on this device", () => {
  const me = { name: "Nadia Carte", phone: "0612345678", city: "Oujda", address: "12 rue de l'atelier" };
  it("comes back as it was kept", () => {
    expect(readReturning(returningJson(me))).toEqual(me);
  });
  it("keeps only the four fields, never the e-mail or the note", () => {
    const kept = JSON.parse(returningJson({ ...me, email: "n@example.ma", note: "x" } as typeof me));
    expect(Object.keys(kept).sort()).toEqual(["address", "city", "name", "phone", "v"]);
  });
  it("ignores anything broken or from another version", () => {
    expect(readReturning(null)).toBeNull();
    expect(readReturning("{")).toBeNull();
    expect(readReturning(JSON.stringify({ ...me, v: 0 }))).toBeNull();
    expect(readReturning(JSON.stringify({ v: 1, name: "N", phone: "12", city: "", address: "" }))).toBeNull();
  });
});
