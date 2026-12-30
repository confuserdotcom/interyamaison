// Editing the made-to-measure rates (CON-78): a plain label and unit for every rate, the "raise or
// lower a family by a percentage" move, and the list of what a save would change.
//
// The owner's rules (approved 2026-12-09):
//  1. a new price is rounded to the nearest 10 DH (5 for a rate under 100 DH, ADR 0008)
//  2. a % change multiplies only the family's DH rates (glass, frame, LED, minimum...);
//     percentage surcharges, size multipliers and the estimate spread stay as they are
//
// Pure functions only. A price shown to the owner (before / after) still comes from priceFor.

import type { Rates } from "./pricing";

export const FAMILIES = ["mirror", "neon", "art", "wood", "wallpaper"] as const;
export type Family = (typeof FAMILIES)[number];

/** dhM2 = dirhams per m², dhM = per metre, dh = per piece or a minimum, pct = a share (stored 0.12 = 12 %), factor = a multiplier */
export type Unit = "dhM2" | "dhM" | "dh" | "pct" | "factor";

export type RateField = { path: string; family: Family | "general"; unit: Unit; scales: boolean; label: { fr: string; en: string } };

// path, unit, French label, English label. One row per number in DEFAULT_RATES (a test keeps the two in step).
const ROWS: [string, Unit, string, string][] = [
  ["mirror.m2.clear", "dhM2", "Miroir, verre clair", "Mirror, clear glass"],
  ["mirror.m2.bronze", "dhM2", "Miroir, verre bronze", "Mirror, bronze glass"],
  ["mirror.m2.smoked", "dhM2", "Miroir, verre fumé", "Mirror, smoked glass"],
  ["mirror.ledM2", "dhM2", "Supplément LED", "LED surcharge"],
  ["mirror.stripM.brass", "dhM", "Contour doré", "Gold strip"],
  ["mirror.stripM.silver", "dhM", "Contour argenté", "Silver strip"],
  ["mirror.stripM.black", "dhM", "Contour noir", "Black strip"],
  ["mirror.stripM.oak", "dhM", "Contour chêne (anciens modèles)", "Oak strip (older pieces)"],
  ["mirror.stripM.walnut", "dhM", "Contour noyer (anciens modèles)", "Walnut strip (older pieces)"],
  ["mirror.stripM.none", "dhM", "Sans contour", "No strip"],
  ["mirror.panelM2.black", "dhM2", "Panneau de cadre noir", "Black frame panel"],
  ["mirror.panelM2.silver", "dhM2", "Panneau de cadre argenté", "Silver frame panel"],
  ["mirror.panelM2.oak", "dhM2", "Panneau de cadre chêne", "Oak frame panel"],
  ["mirror.panelM2.walnut", "dhM2", "Panneau de cadre noyer", "Walnut frame panel"],
  ["mirror.panelM2.brass", "dhM2", "Panneau de cadre doré", "Gold frame panel"],
  ["mirror.outlineExtra.rect", "pct", "Supplément panneau rectangle", "Rectangle panel surcharge"],
  ["mirror.outlineExtra.square", "pct", "Supplément panneau carré", "Square panel surcharge"],
  ["mirror.outlineExtra.rounded", "pct", "Supplément panneau à coins arrondis", "Rounded-corner panel surcharge"],
  ["mirror.outlineExtra.round", "pct", "Supplément panneau rond", "Round panel surcharge"],
  ["mirror.outlineExtra.oval", "pct", "Supplément panneau ovale", "Oval panel surcharge"],
  ["mirror.outlineExtra.arch", "pct", "Supplément panneau arche", "Arch panel surcharge"],
  ["mirror.outlineExtra.hex", "pct", "Supplément panneau hexagone", "Hexagon panel surcharge"],
  ["mirror.outlineExtra.oct", "pct", "Supplément panneau octogone", "Octagon panel surcharge"],
  ["mirror.outlineExtra.sun", "pct", "Supplément panneau soleil", "Sun panel surcharge"],
  ["mirror.outlineExtra.organic", "pct", "Supplément panneau forme libre", "Free-form panel surcharge"],
  ["mirror.spacer", "dh", "Entretoise de cadre ouvert (pièce)", "Open-frame spacer (each)"],
  ["mirror.raisedPct", "pct", "Supplément verre surélevé", "Raised glass surcharge"],
  ["mirror.doubleLinePct", "pct", "Supplément double filet de cadre", "Double frame line surcharge"],
  ["mirror.bevelPct", "pct", "Supplément biseau", "Bevel surcharge"],
  ["mirror.antifogM2", "dhM2", "Anti-buée (anciennes commandes)", "Anti-fog (older orders)"],
  ["neon.base", "dh", "Néon : forfait", "Neon: base price"],
  ["neon.tubeM", "dhM", "Néon : tube, par mètre", "Neon: tube, per metre"],
  ["neon.rgbPct", "pct", "Supplément couleurs RVB", "RGB colour surcharge"],
  ["neon.twoColorPct", "pct", "Supplément deux couleurs", "Two-colour surcharge"],
  ["neon.cutPct", "pct", "Supplément support découpé", "Cut backing surcharge"],
  ["neon.blackPct", "pct", "Supplément support noir", "Black backing surcharge"],
  ["neon.outdoorPct", "pct", "Supplément extérieur", "Outdoor surcharge"],
  ["neon.min", "dh", "Prix minimum d'un néon", "Minimum price of a neon"],
  ["art.printM2", "dhM2", "Impression", "Print"],
  ["art.paintedM2", "dhM2", "Peinture", "Painting"],
  ["art.frameM", "dhM", "Cadre, par mètre", "Frame, per metre"],
  ["art.min", "dh", "Prix minimum d'un tableau", "Minimum price of an artwork"],
  ["wood.wallSmall", "dh", "Bardage jusqu’à 150 cm de large, pose comprise", "Clad wall up to 150 cm wide, fitting included"],
  ["wood.wallBoards", "dh", "Bardage plus large : matériaux, par 150 cm", "Wider clad wall: boards, per 150 cm"],
  ["wood.wallWork", "dh", "Bardage plus large : main-d’œuvre", "Wider clad wall: work"],
  ["wood.wallLed", "dh", "LED du bardage", "Clad wall LED"],
  ["wood.niche", "dh", "Niche 100 × 30 × 30 cm", "Niche 100 × 30 × 30 cm"],
  ["wood.nicheLed", "dh", "LED d’une niche", "Niche LED"],
  ["wood.glass1", "dh", "Vitre jusqu’à 1 m", "Glass up to 1 m"],
  ["wood.glass2", "dh", "Vitre de 1 à 2 m", "Glass from 1 to 2 m"],
  ["wood.glass3", "dh", "Vitre de plus de 2 m", "Glass over 2 m"],
  ["wood.drawer", "dh", "Tiroir 100 × 22 × 30 cm", "Drawer 100 × 22 × 30 cm"],
  ["wood.setPct", "pct", "Remise sur un ensemble", "Set discount"],
  ["wood.setMax", "dh", "Remise maximale sur un ensemble", "Largest set discount"],
  ["wood.screenM2", "dhM2", "Claustra", "Screen"],
  ["wood.ledM", "dhM", "LED du claustra, par mètre", "Screen LED, per metre"],
  ["wood.min", "dh", "Prix minimum d'un claustra", "Minimum price of a screen"],
  ["wallpaper.stockM2", "dhM2", "Papier du catalogue", "Catalogue paper"],
  ["wallpaper.customM2", "dhM2", "Papier sur mesure", "Custom paper"],
  ["wallpaper.hangingM2", "dhM2", "Pose", "Hanging"],
  ["wallpaper.min", "dh", "Prix minimum d'un papier peint", "Minimum price of wallpaper"],
  ["spread", "pct", "Fourchette autour d'une estimation (±)", "Range around an estimate (±)"],
];

export const RATE_FIELDS: RateField[] = ROWS.map(([path, unit, fr, en]) => ({
  path,
  family: (path.split(".")[0] === "spread" ? "general" : path.split(".")[0]) as Family | "general",
  unit,
  // only dirhams move with a percentage change
  scales: unit === "dhM2" || unit === "dhM" || unit === "dh",
  label: { fr, en },
}));

/** the nearest 10 DH, halves up */
export const round10 = (n: number) => Math.round(n / 10) * 10;

/**
 * A new rate, rounded. The owner's rule is the nearest 10 DH; under 100 DH a step of 10 is itself a
 * 10 % move (45 DH/m² to 50 on a +3 % change), so small rates use the nearest 5 (ADR 0008).
 * Never returns less than one step: a paid rate does not round down to zero.
 */
export function roundRate(n: number): number {
  const step = n < 100 ? 5 : 10;
  return Math.max(step, Math.round(n / step) * step);
}

/**
 * Raise (positive) or lower (negative) every DH rate of one family by `pct` percent, each new
 * rate rounded by roundRate (10 DH, 5 under 100). Returns new rates; the input is not changed.
 * A free option (0) stays free; a paid one never rounds down to 0 (the floor is one step).
 * Throws RangeError for a change that is not a finite number or would take prices to 0 or less.
 */
export function scaleFamily(rates: Rates, family: Family, pct: number): Rates {
  if (!Number.isFinite(pct) || pct <= -100) throw new RangeError(`bad percentage: ${pct}`);
  const out = structuredClone(rates);
  if (pct === 0) return out;
  const tree = out[family] as unknown as Record<string, unknown>;
  for (const f of RATE_FIELDS) {
    if (!f.scales || f.family !== family) continue;
    const keys = f.path.split(".").slice(1);
    const holder = keys.slice(0, -1).reduce<Record<string, unknown>>((o, k) => o[k] as Record<string, unknown>, tree);
    const key = keys[keys.length - 1];
    const old = holder[key] as number;
    // (100 + pct) / 100 as an integer product first: 450 * 90 / 100 is exactly 405, where 450 * 0.9 is not
    holder[key] = old === 0 ? 0 : roundRate((old * (100 + pct)) / 100);
  }
  return out;
}

export type RateChange = { path: string; from: number; to: number };

/** every rate that differs, in the order of RATE_FIELDS */
export function diffRates(before: Rates, after: Rates): RateChange[] {
  const get = (r: Rates, path: string) => path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], r) as number;
  return RATE_FIELDS.flatMap((f) => {
    const from = get(before, f.path), to = get(after, f.path);
    return from === to ? [] : [{ path: f.path, from, to }];
  });
}
