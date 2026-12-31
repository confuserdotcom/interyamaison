// What a wall composed in wood costs, line by line, and the pieces it is made of (CON-167): part of
// lib/shop/pricing.ts, which re-exports it. Kept light because the wall composer on the home page loads it.
import { isFree, itemsOf } from "@/lib/boiserie/items";
import { type Item, MIRROR_CM, type Panel, type Storage, type Wall } from "@/lib/boiserie/options";
import { DEFAULT_RATES, type Rates } from "./rates";

/** a mirror is never counted for less than this (the owner's rule, 2026-12-30) */
export const MIRROR_MIN_M2 = 1;
export const tens = (n: number) => Math.round(n / 10) * 10;

/** one mirror of the catalogue, by its size: the m² rate, with or without light */
export const mirrorPrice = (w: number, h: number, led = false, r: Rates = DEFAULT_RATES) => tens(Math.max(MIRROR_MIN_M2, (w * h) / 10_000) * (r.mirror.m2.clear + (led ? r.mirror.ledM2 : 0)));

/** the owner's prices of 2026-12-30 for a mirror in a bouclé frame, per m² of the whole piece; its light costs the same as on any mirror */
export const BOUCLE_M2 = 1000;
export const bouclePrice = (w: number, h: number, led = false, r: Rates = DEFAULT_RATES) => tens(Math.max(MIRROR_MIN_M2, (w * h) / 10_000) * (BOUCLE_M2 + (led ? r.mirror.ledM2 : 0)));
/** what a logo etched in the glass adds, and a sandblasted band along its edge, whatever the size (the owner, 2026-12-30) */
export const LOGO = 300, SANDBLAST = 200;

/** cm: the width one lot of boards covers, and the height the price is for */
export const WALL_LOT = 150, WALL_HIGH = 280;
/** a clad wall, work included: one price up to 150 cm wide, then the boards for each full 150 cm. Higher than 280 cm, the boards grow with it */
export function cladPrice(width: number, height: number, r: Rates = DEFAULT_RATES): number {
  const w = r.wood, tall = Math.max(1, height / WALL_HIGH);
  if (width <= WALL_LOT) return tens(w.wallWork + (w.wallSmall - w.wallWork) * tall);
  return tens(w.wallBoards * Math.floor(width / WALL_LOT) * tall + w.wallWork);
}
/** a glass by its longest side, in cm */
export const glassPrice = (cm: number, r: Rates = DEFAULT_RATES) => (cm <= 100 ? r.wood.glass1 : cm <= 200 ? r.wood.glass2 : r.wood.glass3);
/** a niche in proportion to its front, 100 × 30 cm being the price given, and never under half of it */
export const nichePrice = (w: number, h: number, r: Rates = DEFAULT_RATES) => tens(r.wood.niche * Math.max(0.5, (w * h) / 3000));
/** a drawer in proportion to its width, and never under the price of the 1 m one */
export const drawerPrice = (w: number, r: Rates = DEFAULT_RATES) => tens(r.wood.drawer * Math.max(1, w / 100));

/** one line of a composed wall's price */
export type WallLine = { id: "wall" | "light" | "niche" | "nicheLed" | "glass" | "drawer" | "mirror" | "set"; amount: number; qty: number };
export type WallPrice = { total: number; lines: WallLine[]; /** what the atelier still has to price: storage kinds, or the whole piece */ ask: (Storage | "piece")[] };
/** the styles the price list covers: a cut screen, mouldings, relief and fabric are quoted */
const CLAD: readonly Panel[] = ["slats", "flute", "smooth", "clad"];
const ASKED: readonly Storage[] = ["shelves", "doors", "slides", "glass", "mirrored"];

/**
 * A wall composed on the page, line by line (CON-167). `ask` lists what the price list does not
 * cover: with "piece" in it there is no price at all, else the total is a "from".
 * `mirror`: false in the 3D studio, where the mirror is a piece of its own.
 */
export function wallPrice(w: Wall, r: Rates = DEFAULT_RATES, mirror = true): WallPrice {
  if (!isFree(w) || !CLAD.includes(w.panel) || w.material === "solid" || w.material === "fabric") return { total: 0, lines: [], ask: ["piece"] };
  const lines: WallLine[] = [];
  const add = (id: WallLine["id"], amount: number, qty = 1) => { if (amount && qty) lines.push({ id, amount, qty }); };
  add("wall", cladPrice(w.width, w.height, r));
  if (w.light.some((l) => l !== "niches" && l !== "around")) add("light", r.wood.wallLed);
  const items = itemsOf(w), niches = items.filter((i) => i.kind === "niche"), drawers = items.filter((i) => i.kind === "drawer");
  const sum = (list: readonly Item[], f: (i: Item) => number) => list.reduce((n, i) => n + f(i), 0);
  add("niche", sum(niches, (i) => nichePrice(i.w, i.h, r)), niches.length);
  const lit = niches.filter((i) => i.led), glazed = niches.filter((i) => i.glass);
  add("nicheLed", lit.length * r.wood.nicheLed, lit.length);
  add("glass", sum(glazed, (i) => glassPrice(Math.max(i.w, i.h), r)), glazed.length);
  add("drawer", sum(drawers, (i) => drawerPrice(i.w, r)), drawers.length);
  const hung = mirror && w.work === "entree" && w.mirror !== "none";
  if (hung) {
    const m = MIRROR_CM[w.mirror as keyof typeof MIRROR_CM];
    add("mirror", mirrorPrice(m.w, m.h, w.light.includes("around"), r));
  }
  const gross = lines.reduce((n, l) => n + l.amount, 0);
  if (niches.length + drawers.length + (hung ? 1 : 0) >= 2) add("set", -Math.min(tens(gross * r.wood.setPct), r.wood.setMax));
  // a unit with doors holds its drawers: it is quoted whole
  const ask = w.storage.filter((s) => ASKED.includes(s));
  return { total: lines.reduce((n, l) => n + l.amount, 0), lines, ask };
}
