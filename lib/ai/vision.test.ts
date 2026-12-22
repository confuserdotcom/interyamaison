import { describe, expect, it } from "vitest";
import { bentLines, pieceFromQuery } from "@/lib/shop/pieces";
import { type Reading, studioQuery } from "./vision";

// the reading written by hand for public/catalog/neon-standin-1.jpg (CON-325): "Hello" above "Gorgeous"
const neon = (text: string): Reading => ({
  type: "neon", confidence: 0.9, summary_fr: "Néon rose « Hello Gorgeous »", summary_en: "Pink \"Hello Gorgeous\" neon",
  mirror: null, art: null, wood: null, wallpaper: null,
  neon: { text, font: "script", color: "pink", width_cm: 90, is_drawing: false },
});
const linesOf = (q: string | null) => bentLines(pieceFromQuery("neon", new URLSearchParams(q!)) as never);

describe("studioQuery, a neon read from a photo (CON-325)", () => {
  it("keeps the sign's line break, so the studio bends two lines", () => {
    expect(linesOf(studioQuery(neon("Hello\nGorgeous")))).toEqual(["Hello", "Gorgeous"]);
  });

  it("reads a written-out \\n as a line break too, as a model sometimes escapes it twice", () => {
    expect(linesOf(studioQuery(neon("Hello\\nGorgeous")))).toEqual(["Hello", "Gorgeous"]);
  });

  it("keeps a one-line sign on one line", () => {
    expect(linesOf(studioQuery(neon("Hello Gorgeous")))).toEqual(["Hello Gorgeous"]);
  });
});
