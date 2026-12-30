// The rates every made-to-measure price is worked out from. All are in dirhams (TTC) and editable from the
// admin (shop_settings.rates). Apart from pricing.ts so a page that prices a wall does not load the rest.

export type Rates = {
  mirror: {
    /** DH per m² of mirror, whatever its shape (the owner's price list, 2026-12-30) */
    m2: { clear: number; bronze: number; smoked: number };
    /** what the light adds, per m² */
    ledM2: number;
    /** the thin strip round the glass, per metre: 0 while it comes with the mirror */
    stripM: { brass: number; silver: number; black: number; oak: number; walnut: number; none: number };
    /** a frame panel of its own outline (CON-71), per m² of panel around the glass, by finish */
    panelM2: { brass: number; silver: number; oak: number; walnut: number; black: number };
    /** surcharge on the panel for its outline */
    outlineExtra: { rect: number; square: number; rounded: number; round: number; oval: number; arch: number; hex: number; oct: number; sun: number; organic: number };
    /** frame extras (CON-84): DH for each spacer of an open frame */
    spacer: number;
    /** raised glass: share of the glass price added */
    raisedPct: number;
    /** a double frame line: share of the frame-edge price added */
    doubleLinePct: number;
    bevelPct: number;
    antifogM2: number;
  };
  neon: { base: number; tubeM: number; rgbPct: number; twoColorPct: number; cutPct: number; blackPct: number; outdoorPct: number; min: number };
  art: { printM2: number; paintedM2: number; frameM: number; min: number };
  wood: {
    /** a clad wall 280 cm high, work included, up to 150 cm wide */
    wallSmall: number;
    /** wider: the boards for each full 150 cm, and the work once */
    wallBoards: number; wallWork: number;
    /** the light on a clad wall, wherever the strips go */
    wallLed: number;
    /** a niche 1 m long, 30 × 30 cm; its light, whatever its size */
    niche: number; nicheLed: number;
    /** a glass for a niche: up to 1 m, up to 2 m, longer */
    glass1: number; glass2: number; glass3: number;
    /** a drawer 100 × 22 × 30 cm */
    drawer: number;
    /** taken off a clad wall ordered with at least two other pieces: the set costs less than its parts */
    setPct: number;
    /** and never more than this, so the set always leaves the atelier part of its work on the wall */
    setMax: number;
    screenM2: number; ledM: number; min: number;
  };
  wallpaper: { stockM2: number; customM2: number; hangingM2: number; min: number };
  /** ± share shown around an estimate (0.1 = ±10 %) */
  spread: number;
};

export const DEFAULT_RATES: Rates = {
  mirror: {
    m2: { clear: 500, bronze: 750, smoked: 750 },
    ledM2: 150,
    stripM: { brass: 0, silver: 0, black: 0, oak: 0, walnut: 0, none: 0 },
    // approved by the owner on 2026-12-09 as starting values, editable in the price editor (ADR 0010)
    panelM2: { black: 650, silver: 1100, oak: 850, walnut: 950, brass: 1100 },
    outlineExtra: { rect: 0, square: 0, rounded: 0, round: 0.05, oval: 0.08, arch: 0.1, hex: 0.08, oct: 0.08, sun: 0.35, organic: 0.2 },
    // approved with the table above on 2026-12-09, provisional and editable (ADR 0011)
    spacer: 40,
    raisedPct: 0.1,
    doubleLinePct: 0.6,
    bevelPct: 0.12,
    antifogM2: 650,
  },
  neon: { base: 450, tubeM: 290, rgbPct: 0.25, twoColorPct: 0.1, cutPct: 0.1, blackPct: 0.05, outdoorPct: 0.2, min: 690 },
  art: { printM2: 1500, paintedM2: 3800, frameM: 180, min: 390 },
  // the owner's price list, 2026-12-30; the cut screen keeps its test rate
  wood: { wallSmall: 1350, wallBoards: 1000, wallWork: 450, wallLed: 200, niche: 400, nicheLed: 200, glass1: 500, glass2: 700, glass3: 1200, drawer: 800, setPct: 0.1, setMax: 300, screenM2: 950, ledM: 160, min: 590 },
  wallpaper: { stockM2: 75, customM2: 140, hangingM2: 45, min: 390 },
  spread: 0.1,
};
