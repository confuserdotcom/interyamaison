import { describe, expect, it } from "vitest";
import { fromAddress } from "@/lib/design/document";
import { studioQuery } from "@/lib/design/orderLine";
import { quoteLines } from "./fromDesign";
import { parseLines } from "./lines";

const wall = fromAddress(new URLSearchParams(`r=salon&s=round&w=90&f=oak&l=back&q=2&ww=420&wh=290&more=${encodeURIComponent("type=neon&text=salam&w=90&x=120&y=160")}&more=${encodeURIComponent("type=wallpaper&pattern=zellige&area=12")}`));

describe("a quote made from a request's design (CON-21)", () => {
  const lines = quoteLines(wall);
  it("has one line per piece, with its words and sizes, and no price", () => {
    expect(lines.map((l) => [l.label, l.qty])).toEqual([["Miroir sur mesure, forme ronde", 2], ["Néon sur mesure", 1], ["Papier peint sur mesure", 1]]);
    expect(lines[0].detail).toContain("90 cm");
    expect(lines[1].detail).toMatch(/salam[\s\S]*90 ×/);
    expect(lines[2].detail).toContain("12 m²");
    expect(lines.every((l) => l.unit_c === 0 && l.discount_c === 0)).toBe(true);
  });
  it("keeps what production and the stock read, and opens the whole wall with that piece in hand", () => {
    expect(lines[0].design).toMatchObject({ v: 1, spec: { shape: "round", width: 90, qty: 2 } });
    expect(lines[1].design).toMatchObject({ config: { type: "neon" } });
    for (const [i, l] of lines.entries()) {
      const q = fromAddress(new URLSearchParams(studioQuery(l.design)!));
      expect(q.items).toHaveLength(3);
      expect(q.items[0].piece.kind).toBe(wall.items[i].piece.kind);
    }
  });
  it("fits what the quote editor and the database accept", () => {
    const sent = JSON.stringify(lines.map((l) => ({ ...l, detail: l.detail ?? "", qty: String(l.qty), price: "", discount: "" })));
    expect(parseLines(sent)).toMatchObject({ lines: [{ qty: 2 }, {}, {}] });
    expect(lines.every((l) => l.label.length <= 160 && (l.detail ?? "").length <= 1000)).toBe(true);
  });
});
