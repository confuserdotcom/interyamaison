// What a made-to-measure piece costs. Catalogue items have exact prices;
// anything drawn in the studio gets an ESTIMATE from these rates, shown as a
// range, and the atelier confirms the final price. All rates are in dirhams
// (TTC) and editable from the admin (shop_settings.rates); the defaults are
// test values until the owner sets the real ones.

import { type MirrorSpec, area, outline, perimeter } from "@/lib/mirror";
import { type PieceSpec, neonTubeM } from "./pieces";

export type Rates = {
  mirror: {
    glassM2: { clear: number; bronze: number; smoked: number };
    frameM: { brass: number; oak: number; walnut: number; black: number; none: number };
    thickness: { thin: number; regular: number; wide: number };
    shapeExtra: { arch: number; round: number; rect: number; oval: number; organic: number; sun: number };
    bevelPct: number;
    antifogM2: number;
    ledBase: number;
    ledM: number;
    min: number;
  };
  neon: { base: number; tubeM: number; rgbPct: number; cutPct: number; blackPct: number; outdoorPct: number; min: number };
  art: { printM2: number; paintedM2: number; frameM: number; min: number };
  wood: { slatsM2: number; screenM2: number; panelM2: number; walnutPct: number; ledM: number; min: number };
  wallpaper: { stockM2: number; customM2: number; hangingM2: number; min: number };
  /** ± share shown around an estimate (0.1 = ±10 %) */
  spread: number;
};

export const DEFAULT_RATES: Rates = {
  mirror: {
    glassM2: { clear: 950, bronze: 1200, smoked: 1200 },
    frameM: { brass: 320, oak: 260, walnut: 300, black: 220, none: 0 },
    thickness: { thin: 0.85, regular: 1, wide: 1.35 },
    shapeExtra: { arch: 0.1, round: 0.05, rect: 0, oval: 0.08, organic: 0.2, sun: 0.35 },
    bevelPct: 0.12,
    antifogM2: 650,
    ledBase: 380,
    ledM: 140,
    min: 450,
  },
  neon: { base: 450, tubeM: 290, rgbPct: 0.25, cutPct: 0.1, blackPct: 0.05, outdoorPct: 0.2, min: 690 },
  art: { printM2: 1500, paintedM2: 3800, frameM: 180, min: 390 },
  wood: { slatsM2: 780, screenM2: 950, panelM2: 680, walnutPct: 0.15, ledM: 160, min: 590 },
  wallpaper: { stockM2: 75, customM2: 140, hangingM2: 45, min: 390 },
  spread: 0.1,
};

/** prices end in 0 or 90, like a shop's */
export const roundPrice = (n: number) => {
  const r = Math.round(n / 10) * 10;
  return r >= 300 ? r - 10 : r;
};

export type Estimate = { price: number; low: number; high: number; lines: { label: string; amount: number }[] };

const est = (raw: number, min: number, spread: number, lines: Estimate["lines"]): Estimate => {
  const price = roundPrice(Math.max(min, raw));
  return { price, low: roundPrice(price * (1 - spread)), high: roundPrice(price * (1 + spread)), lines };
};

export function mirrorEstimate(s: MirrorSpec, r: Rates = DEFAULT_RATES): Estimate {
  const m = r.mirror;
  const pts = outline(s.shape, s.width, s.height);
  const a = area(pts), p = perimeter(pts);
  const glass = a * m.glassM2[s.glass] * (1 + m.shapeExtra[s.shape]) * (s.bevel ? 1 + m.bevelPct : 1);
  const frame = s.frame === "none" ? 0 : p * m.frameM[s.frame] * m.thickness[s.thickness];
  const led = s.led === "none" ? 0 : m.ledBase + p * m.ledM;
  const fog = s.antifog ? Math.max(150, a * m.antifogM2) : 0;
  const each = Math.max(m.min, glass + frame + led + fog);
  return est(each * s.qty, m.min, r.spread, [
    { label: "glass", amount: Math.round(glass) }, { label: "frame", amount: Math.round(frame) },
    { label: "led", amount: Math.round(led) }, { label: "antifog", amount: Math.round(fog) },
  ].filter((l) => l.amount > 0));
}

export function pieceEstimate(p: PieceSpec, r: Rates = DEFAULT_RATES): Estimate {
  switch (p.kind) {
    case "neon": {
      const n = r.neon;
      const tube = neonTubeM(p) * n.tubeM;
      let raw = n.base + tube;
      if (p.color === "rgb") raw *= 1 + n.rgbPct;
      if (p.backing === "cut") raw *= 1 + n.cutPct;
      if (p.backing === "black") raw *= 1 + n.blackPct;
      if (p.outdoor) raw *= 1 + n.outdoorPct;
      // a traced drawing is less predictable than letters
      return est(raw, n.min, p.image ? r.spread * 2 : r.spread, [{ label: "tube", amount: Math.round(tube) }]);
    }
    case "art": {
      const a = r.art;
      const m2 = (p.width * p.height) / 10_000;
      const body = m2 * (p.image ? a.printM2 : a.paintedM2);
      const frame = p.frame === "none" ? 0 : ((2 * (p.width + p.height)) / 100) * a.frameM;
      return est(body + frame, a.min, r.spread, [{ label: "art", amount: Math.round(body) }, { label: "frame", amount: Math.round(frame) }]);
    }
    case "wood": {
      const w = r.wood;
      const m2 = (p.width * p.height) / 10_000;
      const rate = p.style === "slats" ? w.slatsM2 : p.style === "screen" ? w.screenM2 : w.panelM2;
      let raw = m2 * rate * (p.wood === "walnut" ? 1 + w.walnutPct : 1);
      if (p.led) raw += (p.width / 100) * w.ledM;
      return est(raw, w.min, r.spread, [{ label: "wood", amount: Math.round(raw) }]);
    }
    case "wallpaper": {
      const w = r.wallpaper;
      const paper = p.area * (p.pattern === "custom" || p.image ? w.customM2 : w.stockM2) * 1.1; // 10 % for pattern matching
      const hang = p.hanging ? p.area * w.hangingM2 : 0;
      return est(paper + hang, w.min, r.spread, [{ label: "paper", amount: Math.round(paper) }, { label: "hanging", amount: Math.round(hang) }]);
    }
  }
}
