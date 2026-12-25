import { describe, expect, it } from "vitest";
import { type PieceKind, pieceFromQuery } from "@/lib/shop/pieces";
import { fromQuery } from "@/lib/mirror";
import { designRows } from "@/lib/requests/design";
import { priceFor } from "@/lib/shop/pricing";
import { pieceRows } from "./words";

describe("a neon's order summary names everything the atelier must make", () => {
  const rows = (q: string, lang: "fr" | "en" = "fr") => Object.fromEntries(pieceRows(pieceFromQuery("neon", new URLSearchParams(q)), lang));
  it("says the second colour and the shape (CON-264, CON-266)", () => {
    expect(rows("text=Dream%0ABig&color=blue&c2=pink&icon=star")).toMatchObject({ "Couleur de la ligne suivante": "Rose", Symbole: "Étoile (après les mots)" });
    expect(rows("text=Dream%0ABig&color=blue&c2=pink&icon=star&ia=start", "en")).toMatchObject({ "Colour of the next line": "Pink", Symbol: "Star (before the words)" });
  });
  it("says neither on a plain sign", () => {
    const r = rows("text=salam&color=pink&c2=white");
    expect(r).not.toHaveProperty("Couleur de la ligne suivante");
    expect(r).not.toHaveProperty("Symbole");
  });
});

describe("what is charged is written on the order (CON-278)", () => {
  const CASES: [PieceKind | "mirror", string, string[]][] = [
    ["neon", "text=Interya&w=90", ["text=Barbershop Oujda 24h", "text=Bonne\nnuit", "color=rgb", "backing=black", "backing=cut", "out=1", "icon=star", "w=120", "img=/uploads/a.png"]],
    ["wood", "style=slats&wood=oak&w=120&h=240", ["led=1", "wood=walnut", "style=screen", "style=panel", "w=200", "h=270"]],
    ["wallpaper", "pattern=arches&area=10", ["pose=0", "pattern=custom", "area=20"]],
    ["art", "w=60&h=80&frame=none", ["frame=oak", "w=90", "h=120", "img=/uploads/a.png"]],
    ["mirror", "s=arch&w=80&h=160&f=brass", ["f=none", "f=oak", "f=walnut", "f=black", "t=slim", "t=bold", "g=bronze", "g=smoked", "b=1", "fog=1", "l=back", "l=front", "w=100", "h=180", "s=organic", "s=round", "fo=square", "fd=1"]],
    ["mirror", "s=arch&w=80&h=160&f=brass&fo=square&pm=10", ["gr=1", "ff=open", "pm=20", "fo=follow"]],
  ];
  const read = (kind: PieceKind | "mirror", q: URLSearchParams) => (kind === "mirror" ? fromQuery(q) : pieceFromQuery(kind, q));
  for (const lang of ["fr", "en"] as const) it.each(CASES)(`%s, in ${lang}: a change that moves the price changes the words`, (kind, from, changes) => {
    const look = (q: URLSearchParams) => {
      const spec = read(kind, q);
      // an order line keeps the values, not their labels
      const rows = "kind" in spec ? pieceRows(spec, lang) : designRows(spec, lang).slice(0, -2);
      return { unit: priceFor({ from: "studio", spec }).unit, words: rows.map(([, v]) => v).join(", ") };
    };
    const plain = look(new URLSearchParams(from));
    let moved = 0;
    for (const c of changes) {
      const q = new URLSearchParams(from), at = c.indexOf("=");
      q.set(c.slice(0, at), c.slice(at + 1));
      const now = look(q);
      if (now.unit === plain.unit) continue;
      moved++;
      expect(now.words, `${kind} ${c}: ${plain.unit} -> ${now.unit} DH`).not.toBe(plain.words);
    }
    // every one of these is charged: a name misspelt here would test nothing
    expect(moved, `${kind}: ${moved} of ${changes.length} changes move the price`).toBeGreaterThanOrEqual(kind === "mirror" ? changes.length - 2 : changes.length - 1);
  });
});
