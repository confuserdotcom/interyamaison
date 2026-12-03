import { describe, expect, it } from "vitest";
import { convertRefusal } from "./convert";

describe("convertRefusal", () => {
  it("explains each refusal the database can give", () => {
    for (const code of ["stale", "cancelled", "totals_mismatch", "no_contact", "not_found"]) {
      expect(convertRefusal({ message: code })).not.toMatch(/n'a pas abouti/);
    }
  });
  it("a permission error from Postgres reads as a role problem", () => {
    expect(convertRefusal({ code: "42501", message: "forbidden" })).toMatch(/rôle/);
  });
  it("anything else says nothing was created, so a retry is safe", () => {
    expect(convertRefusal({ message: "connection reset" })).toMatch(/Rien n'a été créé/);
    expect(convertRefusal(null)).toMatch(/Rien n'a été créé/);
  });
  it("does not match a code inside a longer message", () => {
    expect(convertRefusal({ message: "not_stale" })).toMatch(/n'a pas abouti/);
  });
});
