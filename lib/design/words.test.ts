import { describe, expect, it } from "vitest";
import { pieceFromQuery } from "@/lib/shop/pieces";
import { pieceRows } from "./words";

describe("a neon's order summary names everything the atelier must make", () => {
  const rows = (q: string, lang: "fr" | "en" = "fr") => Object.fromEntries(pieceRows(pieceFromQuery("neon", new URLSearchParams(q)), lang));
  it("says the second colour and the shape (CON-264, CON-266)", () => {
    expect(rows("text=Dream%0ABig&color=blue&c2=pink&icon=star")).toMatchObject({ "Couleur de la ligne suivante": "Rose", Forme: "Étoile (après les mots)" });
    expect(rows("text=Dream%0ABig&color=blue&c2=pink&icon=star&ia=start", "en")).toMatchObject({ "Colour of the next line": "Pink", Shape: "Star (before the words)" });
  });
  it("says neither on a plain sign", () => {
    const r = rows("text=salam&color=pink&c2=white");
    expect(r).not.toHaveProperty("Couleur de la ligne suivante");
    expect(r).not.toHaveProperty("Forme");
  });
});
