import { describe, expect, it } from "vitest";
import { pagePath } from "./pagePath";

describe("pagePath (CON-425)", () => {
  it("a page inside a shared section is read from the address", () => {
    expect(pagePath("fr", "/catalogue", "/fr/catalogue/miroirs")).toBe("/catalogue/miroirs");
    expect(pagePath("en", "/catalogue", "/en/catalogue")).toBe("/catalogue");
  });

  it("anywhere else, the path given stands", () => {
    expect(pagePath("fr", "/catalogue/miroirs", "/fr/catalogue/miroirs")).toBe("/catalogue/miroirs");
    expect(pagePath("fr", "/catalogue", "/fr/catalogues")).toBe("/catalogue");
    expect(pagePath("fr", "/catalogue", "/en/catalogue/miroirs")).toBe("/catalogue");
    expect(pagePath("fr", "", "/fr/inconnu")).toBe("");
    expect(pagePath("fr", "/panier", null)).toBe("/panier");
  });
});
