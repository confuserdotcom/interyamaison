import { describe, expect, it } from "vitest";
import type { Img, OptionRule, Product } from "@/lib/shop/catalog";
import { byShot, lookDims, missingSheet, photoCoverage } from "./photoCoverage";

const pic = (shows?: Record<string, string>): Img => ({ src: "/a.jpg", w: 1, h: 1, alt: { fr: "a", en: "a" }, ...(shows ? { shows } : {}) });
const label = (fr: string) => ({ fr, en: fr });
// two finishes, a LED that shows in pictures, a fixing that does not
const base: Pick<Product, "variants" | "finishes" | "options" | "rules" | "images"> = {
  variants: [{ id: "60", label: label("Ø 60 cm"), dims: label(""), price: 1000 }, { id: "80", label: label("Ø 80 cm"), dims: label(""), price: 1400 }],
  finishes: [{ id: "laiton", label: label("Laiton"), swatch: "#b08d57" }, { id: "noir", label: label("Noir; mat"), swatch: "#222222" }],
  options: [
    { id: "led", label: label("LED"), values: [{ id: "chaude", label: label("Chaude") }, { id: "froide", label: label("Froide") }] },
    { id: "fixation", label: label("Fixation"), looks: false, values: [{ id: "vis", label: label("Vis") }, { id: "colle", label: label("Colle") }] },
  ],
  images: [],
};
const shows = (c: ReturnType<typeof photoCoverage>) => c!.rows.map((r) => r.shows);

describe("which looks have their own picture (CON-170)", () => {
  it("counts the finish and the options that show, never the size or an option that does not", () => {
    expect(lookDims(base)).toEqual(["finish", "led"]);
    expect(shows(photoCoverage(base))).toEqual([
      { finish: "laiton", led: "chaude" }, { finish: "laiton", led: "froide" }, { finish: "noir", led: "chaude" }, { finish: "noir", led: "froide" },
    ]);
  });
  it("has nothing to say about a product that looks one way only", () => {
    expect(photoCoverage({ ...base, finishes: [base.finishes![0]], options: [] })).toBeNull();
  });
  it("gives a picture to every look it agrees with, and calls one of no particular look general", () => {
    const c = photoCoverage({ ...base, images: [pic(), pic({ size: "80" }), pic({ finish: "noir" }), pic({ finish: "laiton", led: "froide", size: "60" }), pic({ fixation: "vis" })] })!;
    expect(c.general).toEqual([0, 1, 4]);
    expect(c.rows.map((r) => r.own)).toEqual([[], [3], [2], [2]]);
  });
  it("leaves out a look the rules forbid with every size, and keeps one allowed with any", () => {
    const rules: OptionRule[] = [
      { if: { finish: "noir" }, not: { led: ["froide"] }, why: label("Pas de LED froide sur le noir.") },
      { if: { size: "60" }, not: { led: ["chaude"] }, why: label("La LED chaude commence à 80.") },
    ];
    expect(shows(photoCoverage({ ...base, rules }))).toEqual([{ finish: "laiton", led: "chaude" }, { finish: "laiton", led: "froide" }, { finish: "noir", led: "chaude" }]);
  });
  it("lists only the first looks past the cap, and says so", () => {
    const c = photoCoverage(base, 3)!;
    expect(c.rows).toHaveLength(3);
    expect(c.capped).toBe(true);
    expect(photoCoverage(base)!.capped).toBe(false);
  });
});

describe("the sheet of looks still to photograph", () => {
  it("has a column per choice in words, the codes last, and only the looks without their picture", () => {
    const p = { ...base, images: [pic({ finish: "laiton" })] };
    const sheet = missingSheet(p, photoCoverage(p)!, "fr", { choice: (k) => (k === "finish" ? "Finition" : "LED"), codes: "Codes" });
    expect(sheet).toBe("﻿Finition;LED;Codes\r\n\"Noir; mat\";Chaude;finish=noir, led=chaude\r\n\"Noir; mat\";Froide;finish=noir, led=froide\r\n");
  });
});

describe("the same coverage by shot (CON-311)", () => {
  const SHOTS = ["packshot", "angle", "room"] as const;
  const shot = (s: string | undefined, shows?: Record<string, string>): Img => ({ ...pic(shows), ...(s ? { shot: s } : {}) });
  it("fills a look's cell with its own picture of that shot, else a general one, else nothing", () => {
    const images = [
      shot("packshot", { finish: "laiton", led: "chaude" }), // 0: own packshot of the first look
      shot("room"), // 1: a general room picture
      shot("angle", { finish: "noir" }), // 2: an angle of both black looks
      shot(undefined, { finish: "laiton", led: "froide" }), // 3: a hand photo, no shot
    ];
    const c = photoCoverage({ ...base, images })!;
    const g = byShot(c, images, SHOTS);
    expect(g.shots).toEqual(["packshot", "angle", "room"]);
    expect(g.cells).toEqual([
      [{ own: 0 }, null, { general: 1 }],
      [null, null, { general: 1 }],
      [null, { own: 2 }, { general: 1 }],
      [null, { own: 2 }, { general: 1 }],
    ]);
    expect(g.unshot).toEqual([[], [3], [], []]);
  });
  it("adds a column for a shot the product's pictures name that the list does not", () => {
    const images = [shot("macro", { finish: "noir", led: "chaude" })];
    const g = byShot(photoCoverage({ ...base, images })!, images, SHOTS);
    expect(g.shots).toEqual(["packshot", "angle", "room", "macro"]);
    expect(g.cells[2][3]).toEqual({ own: 0 });
  });
});
