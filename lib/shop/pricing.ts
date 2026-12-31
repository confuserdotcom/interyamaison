// What a made-to-measure piece costs. Catalogue items have exact prices;
// anything drawn in the studio is priced from the rates (rates.ts). Mirrors and
// clad walls follow the owner's own list (2026-12-30) and have one price; the
// rest is an ESTIMATE, shown as a range the atelier confirms.

import { type MirrorSpec, area, hasPanel, isOpen, outerOutline, perimeter, shapeOutline, spacerCount, fromQuery, toQuery } from "@/lib/mirror";
import { type CategoryId, type Finish, type Product, type Variant, finishOf, onQuote } from "./catalog";
import { type Choices, choicesDelta, defaultChoices, resolveChoices } from "./choices";
import { type PieceSpec, bentLines, madeOf, neonSecondColor, neonTubeM, pieceFromQuery, pieceToQuery } from "./pieces";
import { DEFAULT_RATES, type Rates } from "./rates";
import { MIRROR_MIN_M2, cladPrice, tens, wallPrice } from "./wallPrice";
import { type Applied, type Deal, type LineScope, bestPromotion } from "./promotions";

export { DEFAULT_RATES, type Rates } from "./rates";
export { BOUCLE_M2, LOGO, MIRROR_MIN_M2, SANDBLAST, bouclePrice, type WallLine, type WallPrice, cladPrice, drawerPrice, glassPrice, mirrorPrice, nichePrice, wallPrice } from "./wallPrice";

/** prices end in 0 or 90, like a shop's */
export const roundPrice = (n: number) => {
  const r = Math.round(n / 10) * 10;
  return r >= 300 ? r - 10 : r;
};

/**
 * What is paid now on an order with a made-to-measure piece, in dirhams. It is a share of the
 * total, not a price: it goes to the nearest 10 DH and does not follow the 0-or-90 rule above
 * (the owner's decision, CON-193). `pct` is a fraction: 0.3 is 30 %.
 */
export const roundDeposit = (total: number, pct: number) => Math.round((total * pct) / 10) * 10;

/** raw: before the minimum and the rounding, to measure what a change adds */
export type Estimate = { price: number; low: number; high: number; raw: number; lines: { label: string; amount: number }[] };

const est = (raw: number, min: number, spread: number, lines: Estimate["lines"]): Estimate => {
  const price = roundPrice(Math.max(min, raw));
  return { price, low: roundPrice(price * (1 - spread)), high: roundPrice(price * (1 + spread)), raw, lines };
};

/** the least a mirror costs */
const mirrorFloor = (r: Rates) => r.mirror.m2.clear * MIRROR_MIN_M2;

/**
 * A mirror, by the m² of the rectangle it is cut from: the shape is included, and so is the strip
 * round it while its rate is 0. These are the atelier's own prices, so there is no range and no
 * shop rounding: 500 DH shows as 500 DH.
 */
export function mirrorEstimate(s: MirrorSpec, r: Rates = DEFAULT_RATES): Estimate {
  const m = r.mirror;
  const pts = shapeOutline(s), a = area(pts);
  const m2 = Math.max(MIRROR_MIN_M2, (s.width * s.height) / 10_000);
  // the outside: the panel when the frame has its own outline (CON-71), else the glass itself
  const outer = hasPanel(s) ? outerOutline(s) : pts;
  const glass = m2 * m.m2[s.glass] * (s.bevel ? 1 + m.bevelPct : 1);
  // an open frame (CON-84) has no panel: the glass is held by spacers instead
  const panel = hasPanel(s) && !isOpen(s) ? Math.max(0, area(outer) - a) * m.panelM2[s.frame] * (1 + m.outlineExtra[s.fo]) : 0;
  const spacers = spacerCount(s) * m.spacer;
  const raised = s.raised ? glass * m.raisedPct : 0;
  const frame = perimeter(outer) * m.stripM[s.frame];
  const double = s.double ? frame * m.doubleLinePct : 0;
  const led = s.led === "none" ? 0 : m2 * m.ledM2;
  const fog = s.antifog ? Math.max(150, a * m.antifogM2) : 0;
  const one = glass + raised + panel + spacers + frame + double + led + fog;
  const price = tens(one) * s.qty;
  return {
    price, low: price, high: price, raw: one * s.qty,
    lines: [
      { label: "glass", amount: Math.round(glass) }, { label: "raised", amount: Math.round(raised) }, { label: "panel", amount: Math.round(panel) },
      { label: "spacers", amount: Math.round(spacers) }, { label: "frame", amount: Math.round(frame) }, { label: "double", amount: Math.round(double) },
      { label: "led", amount: Math.round(led) }, { label: "antifog", amount: Math.round(fog) },
    ].filter((l) => l.amount > 0),
  };
}

/** what a wide frame, a floating one and a mat add to the slim frame's rate per metre: starting values until the atelier gives its own (CON-457) */
const ART_EDGE = { thin: 1, wide: 1.5, float: 1.25 }, ART_MAT = 0.5;

export function pieceEstimate(p: PieceSpec, r: Rates = DEFAULT_RATES): Estimate {
  switch (p.kind) {
    case "neon": {
      const n = r.neon;
      const tube = neonTubeM(p) * n.tubeM;
      let raw = n.base + tube;
      if (p.color === "rgb") raw *= 1 + n.rgbPct;
      // a second colour is a second LED strip and its joins (CON-264, the owner's rule: +10 %)
      if (neonSecondColor(p)) raw *= 1 + n.twoColorPct;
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
      const frame = p.frame === "none" ? 0 : ((2 * (p.width + p.height)) / 100) * a.frameM * (ART_EDGE[p.edge ?? "thin"] + (p.mat ? ART_MAT : 0));
      return est(body + frame, a.min, r.spread, [{ label: "art", amount: Math.round(body) }, { label: "frame", amount: Math.round(frame) }]);
    }
    case "wood": {
      const w = r.wood;
      const made = madeOf(p);
      if (made || p.style !== "screen") {
        // the atelier's own prices: no range, no shop rounding
        const price = made ? wallPrice(made, r, false).total : cladPrice(p.width, p.height, r) + (p.led ? w.wallLed : 0);
        return { price, low: price, high: price, raw: price, lines: [{ label: "wood", amount: price }] };
      }
      const m2 = (p.width * p.height) / 10_000;
      let raw = m2 * w.screenM2;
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

// ---------------------------------------------------------------------------
// One price for one configuration, wherever it is shown (eng D3): the product
// page, the studio and the cart all ask priceFor. A catalogue piece costs its
// variant price plus its finish; a studio piece opened from a product costs
// that price while it is what the product sells, and the changes on top once it
// is not (fromProduct, CON-278). A piece made from nothing is a rate estimate.

export type Quote = {
  unit: number;
  qty: number;
  total: number;
  /** a made-to-measure estimate (shown as a range), not a catalogue price */
  estimate: boolean;
  low: number;
  high: number;
  /** the catalogue variant and finish the price came from, when it did */
  variant?: string;
  finish?: string;
  /** the option choices it was priced with, every group of the product (CON-156) */
  choices?: Choices;
  /** a catalogue piece the client changed in the studio: its price starts from the product's, but it is made to measure (CON-278) */
  changed?: true;
  /** the list price of one piece, when a promotion lowered `unit` (ADR 0006) */
  was?: number;
  /** the one promotion applied, and what it took off each piece */
  promotion?: Applied;
};

/** what priceFor reads from a product: enough to price it, small enough to send to the browser */
export type Priced = Pick<Product, "slug" | "name" | "kind" | "category" | "variants" | "finishes" | "options" | "rules" | "config" | "active" | "madeToOrder" | "fragile">;
export const priced = (p: Product): Priced => ({
  slug: p.slug, name: p.name, kind: p.kind, category: p.category, variants: p.variants, finishes: p.finishes, options: p.options, ...(p.rules?.length ? { rules: p.rules } : {}), config: p.config,
  active: p.active, madeToOrder: p.madeToOrder, fragile: p.fragile,
});

export type PriceConfig =
  /** `choices` not sent take the group's first value, as the product page opens on */
  | { from: "product"; product: Priced; variant: string; finish?: string; choices?: Choices; qty?: number }
  | { from: "studio"; spec: MirrorSpec | PieceSpec; product?: Priced | null; qty?: number };

/** "60x90" is 60 × 90 cm, "80" is a round or a width-only piece; "roll" has no size */
export function variantSize(id: string): [number, number | null] | null {
  const m = /^(\d+)(?:x(\d+))?$/.exec(id);
  return m ? [Number(m[1]), m[2] ? Number(m[2]) : null] : null;
}

const isMirror = (x: MirrorSpec | PieceSpec): x is MirrorSpec => !("kind" in x);

/** the studio piece's size in cm: [width, height], height null when only the width counts */
function studioSize(x: MirrorSpec | PieceSpec): [number, number | null] | null {
  if (isMirror(x)) return [x.width, x.height];
  if (x.kind === "neon") return [x.width, null];
  if (x.kind === "wallpaper") return null;
  return [x.width, x.height];
}

/** the finish ids the studio piece could stand for, in the catalogue's words */
function studioFinishes(x: MirrorSpec | PieceSpec): string[] {
  // most specific first: anti-fog is an option on top of a light tone
  if (isMirror(x)) return [x.antifog ? "antifog" : "", x.tone, x.frame].filter(Boolean);
  if (x.kind === "neon") return [x.color];
  if (x.kind === "art") return [x.frame];
  if (x.kind === "wood") return [x.wood];
  return [x.color];
}

/**
 * The option values a studio piece stands for: a group that names a studio parameter
 * (`studio: "fog"`) takes the value written there, the mirror of studioQuery. A group with
 * no parameter, or a parameter the piece does not match, keeps its first value.
 */
export function studioChoices(p: Pick<Product, "options">, x: MirrorSpec | PieceSpec): Choices {
  const q = new URLSearchParams(isMirror(x) ? toQuery(x) : pieceToQuery(x));
  const out: Choices = {};
  for (const g of p.options ?? []) {
    const at = g.studio ? q.get(g.studio) : undefined;
    const v = (g.studio && g.values.find((v) => (v.studio === undefined ? v.id : v.studio) === at)) || g.values[0];
    if (v) out[g.id] = v.id;
  }
  return out;
}

/** the product variant a studio piece matches, if its size is one the product is sold in */
export function matchVariant(p: Pick<Product, "variants">, x: MirrorSpec | PieceSpec): Variant | undefined {
  const size = studioSize(x);
  if (!size) return undefined;
  const [w, h] = size;
  return p.variants.find((v) => {
    const vs = variantSize(v.id);
    if (!vs) return false;
    const [vw, vh] = vs;
    // "80" on a mirror is a round: 80 × 80
    // a wood piece sold by its width alone is that piece at any height
    return vw === w && (vh ?? (isMirror(x) ? vw : h)) === h;
  });
}

/** what is made, whatever room it is shown in, wherever it hangs, however many and however bright */
function madeKey(x: MirrorSpec | PieceSpec): string {
  const own: Record<string, unknown> = { ...x };
  for (const k of isMirror(x) ? ["room", "wall", "floor", "decor", "style", "ww", "wh", "x", "y", "qty", "arr", "gap"] : ["glow", "zoom", "cx", "cy"]) delete own[k];
  if (!isMirror(x) && x.kind === "neon") own.text = bentLines(x).join("\n");
  // the picture replaces the words or the artwork
  if (!isMirror(x) && "image" in x && x.image) { delete own.text; delete own.art; }
  return JSON.stringify(Object.entries(own).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)));
}

const rawOf = (x: MirrorSpec | PieceSpec, r: Rates) => (isMirror(x) ? mirrorEstimate({ ...x, qty: 1 }, r) : pieceEstimate(x, r)).raw;

/**
 * The price of a studio piece opened from a product (the owner's rule, CON-278): the catalogue price, plus
 * what the client's changes add.
 * - As the product sells it: its catalogue price, to the dirham.
 * - Changed, at a size it is sold in: that price plus what the changes add, never less.
 * - Any other size: the sizes sold, with the same changes, set the price. They are put in order of what they
 *   take to make, and the price climbs in a straight line from one to the next; past the biggest it grows by
 *   what the rest adds, under the smallest it shrinks in proportion. So a centimetre more never makes a piece
 *   cheaper, and none makes it jump.
 * - A painting at a size it is not sold in: the full estimate, as it always was, and never under the price of a
 *   size sold that fits inside it. It is painted or printed for that one client, at a rate far above the
 *   catalogue's; from the catalogue price a 70 x 90 would lose over 1000 DH.
 * Null when the product has no size to start from (a roll, a piece of another kind).
 */
function fromProduct(p: Priced, x: MirrorSpec | PieceSpec, r: Rates): { unit: number; variable: number; variant: Variant; finish?: Finish; choices: Choices; changed: boolean } | null {
  const size = studioSize(x);
  if (!size || !p.config || p.config.type !== (isMirror(x) ? "mirror" : x.kind)) return null;
  const [w, h] = size;
  const f = studioFinishes(x).map((id) => finishOf(p, id)).find(Boolean);
  // option groups tied to a studio parameter follow the drawing; the others keep their first values
  const ch = studioChoices(p, x);
  const sold = p.variants.flatMap((v) => {
    const s = variantSize(v.id);
    if (!s) return [];
    // "80" on a mirror is a round: 80 x 80
    const [vw, vh] = [s[0], h === null ? null : s[1] ?? (isMirror(x) ? s[0] : h)];
    const ref = new URLSearchParams(studioQuery(p, v.id, f?.id, 1, ch)!);
    return [{ v, vw, vh, price: v.price + (f?.delta ?? 0) + choicesDelta(p, ch), as: isMirror(x) ? { ...fromQuery(ref), qty: 1 } : pieceFromQuery(x.kind, ref) }];
  });
  type Sold = (typeof sold)[number];
  if (!sold.length) return null;
  const at = (o: Sold): MirrorSpec | PieceSpec => ({ ...x, width: o.vw, ...(o.vh === null ? {} : { height: o.vh }) }) as MirrorSpec | PieceSpec;
  /** what the changes add, the size aside */
  const extras = (o: Sold) => Math.max(0, tens(rawOf(at(o), r) - rawOf(o.as, r)));
  const done = (o: Sold, unit: number, changed: boolean) => ({ unit, variable: Math.abs(unit - o.price), variant: o.v, finish: f, choices: ch, changed });

  const same = sold.find((o) => o.vw === w && o.vh === h);
  if (same) return done(same, same.price + extras(same), madeKey(x) !== madeKey(same.as));
  if (!isMirror(x) && x.kind === "art") {
    const fits = sold.filter((o) => o.vw <= w && (h === null || o.vh! <= h)).sort((a, b) => b.price + extras(b) - a.price - extras(a))[0];
    const e = pieceEstimate(x, r).price, least = fits ? fits.price + extras(fits) : 0;
    return { ...done(fits ?? sold[0], Math.max(e, least), true), variable: Math.max(e, least) };
  }
  // the sizes sold, made with this client's changes: what each takes to make, and what it costs
  const steps = sold.map((o) => ({ o, raw: rawOf(at(o), r), unit: o.price + extras(o) })).sort((a, b) => a.raw - b.raw || a.unit - b.unit);
  // a bigger size never costs less than a smaller one here, even if the catalogue says so
  for (let i = 1; i < steps.length; i++) steps[i].unit = Math.max(steps[i].unit, steps[i - 1].unit);
  const raw = rawOf(x, r);
  const over = steps.findIndex((t) => t.raw >= raw);
  if (over === 0) return done(steps[0].o, Math.max(isMirror(x) ? mirrorFloor(r) : r[x.kind].min, tens((steps[0].unit * raw) / Math.max(1, steps[0].raw))), true);
  const under = steps.at(over < 0 ? -1 : over - 1)!;
  if (over < 0) return done(under.o, under.unit + tens(raw - under.raw), true);
  const next = steps[over];
  const along = (raw - under.raw) / Math.max(1, next.raw - under.raw);
  // what is uncertain is counted from the nearer of the two sizes
  return done((along < 0.5 ? under : next).o, under.unit + tens((next.unit - under.unit) * along), true);
}

const fixed = (unit: number, qty: number, variant?: string, finish?: string, choices?: Choices): Quote =>
  ({ unit, qty, total: unit * qty, estimate: false, low: unit * qty, high: unit * qty, variant, finish, ...(choices && Object.keys(choices).length ? { choices } : {}) });

/** the catalogue family of a studio piece, so a promotion on mirrors covers a drawn mirror too */
const STUDIO_FAMILY: Record<PieceSpec["kind"] | "mirror", CategoryId> = {
  mirror: "miroirs", neon: "neons", art: "tableaux", wood: "bois", wallpaper: "papier-peint",
};

/** the list price, before any promotion, and what the line is for deciding which promotions cover it */
function listQuote(c: PriceConfig, r: Rates): { q: Quote; scope: LineScope } {
  if (c.from === "product") {
    const p = c.product;
    const v = p.variants.find((x) => x.id === c.variant) ?? p.variants[0];
    const f = finishOf(p, c.finish);
    // a choice the product does not offer is refused before this, in priceLine; here it falls back to the first values
    const ch = resolveChoices(p, c.choices) ?? defaultChoices(p);
    return { q: fixed(v.price + (f?.delta ?? 0) + choicesDelta(p, ch), Math.max(1, c.qty ?? 1), v.id, f?.id, ch), scope: { category: p.category, slug: p.slug, estimate: false } };
  }
  const x = c.spec;
  // composed furniture, and a piece the shop sells on quote: the atelier gives the price (CON-457)
  const made = !isMirror(x) && x.kind === "wood" ? madeOf(x) : null;
  if ((made && wallPrice(made, r, false).ask.length) || (c.product && onQuote(c.product)))
    return { q: fixed(0, Math.max(1, c.qty ?? (isMirror(x) ? x.qty : 1))), scope: { category: c.product?.category ?? STUDIO_FAMILY[isMirror(x) ? "mirror" : x.kind], slug: c.product?.slug ?? null, estimate: false } };
  const qty = Math.max(1, c.qty ?? (isMirror(x) ? x.qty : 1));
  const own = c.product ? fromProduct(c.product, x, r) : null;
  if (c.product && own) {
    const q = fixed(own.unit, qty, own.variant.id, own.finish?.id, own.choices);
    const scope = { category: c.product.category, slug: c.product.slug, estimate: own.variable > 0 };
    if (!own.changed) return { q, scope };
    // only what was added is uncertain: the catalogue part of the price is not
    const give = tens(own.variable * r.spread);
    return { q: { ...q, changed: true, estimate: own.variable > 0, low: (own.unit - give) * qty, high: (own.unit + give) * qty }, scope };
  }
  const scope: LineScope = { category: STUDIO_FAMILY[isMirror(x) ? "mirror" : x.kind], slug: null, estimate: true };
  if (isMirror(x)) {
    // one mirror, rounded, times the quantity: the order prices each line the same way
    const one = mirrorEstimate({ ...x, qty: 1 }, r);
    return { q: { unit: one.price, qty, total: one.price * qty, estimate: true, low: one.low * qty, high: one.high * qty }, scope };
  }
  const e = pieceEstimate(x, r);
  return { q: { unit: e.price, qty, total: e.price * qty, estimate: true, low: e.low * qty, high: e.high * qty }, scope };
}

/**
 * The price of one configuration. With `deal`, the single best promotion running at
 * `deal.now` is applied (ADR 0006): this is the only place a promotion lowers a price.
 */
export function priceFor(c: PriceConfig, r: Rates = DEFAULT_RATES, deal?: Deal): Quote {
  const { q, scope } = listQuote(c, r);
  if (!deal?.promotions.length) return q;
  const promotion = bestPromotion(deal.promotions, scope, q.unit, deal.now, deal.code);
  if (!promotion) return q;
  const unit = q.unit - promotion.off;
  const total = unit * q.qty;
  // an estimate's range moves by the same share as its price; a fixed price has no range
  const share = q.unit ? unit / q.unit : 0;
  const low = q.estimate ? Math.round(q.low * share) : total;
  const high = q.estimate ? Math.round(q.high * share) : total;
  return { ...q, unit, total, low, high, was: q.unit, promotion };
}

/** the cheapest way to buy a product (its "from" price), promotion included: priceFor on each size */
export function lowestPrice(p: Priced, r: Rates = DEFAULT_RATES, deal?: Deal): Quote {
  return p.variants
    .map((v) => priceFor({ from: "product", product: p, variant: v.id }, r, deal))
    .reduce((a, b) => (b.unit < a.unit ? b : a));
}

/**
 * The studio link for a product as chosen on its page (journey 6A): its preset,
 * with the chosen size, finish and quantity written in, and from=<slug> so the
 * studio shows the same price and a way back.
 */
export function studioQuery(p: Pick<Product, "slug" | "config" | "options">, variant: string, finish?: string, qty = 1, choices?: Choices): string | null {
  if (!p.config) return null;
  const type = p.config.type;
  const q = new URLSearchParams(p.config.query);
  const size = variantSize(variant);
  if (size && type !== "wallpaper") {
    const [w, h] = size;
    q.set("w", String(w));
    if (type === "mirror") q.set("h", String(h ?? w));
    else if (h != null) q.set("h", String(h));
  }
  if (finish) {
    if (type === "mirror") {
      if (finish === "antifog") q.set("fog", "1");
      else if (["warm", "neutral", "cool"].includes(finish)) q.set("k", finish);
      else q.set("f", finish);
    } else q.set({ neon: "color", art: "frame", wood: "wood", wallpaper: "color" }[type], finish.replace(/^#/, ""));
  }
  // an option group that names a studio parameter writes its chosen value there
  for (const g of p.options ?? []) {
    const v = g.values.find((x) => x.id === choices?.[g.id]) ?? g.values[0];
    if (!g.studio || !v) continue;
    const val = v.studio === undefined ? v.id : v.studio;
    if (val === null) q.delete(g.studio);
    else q.set(g.studio, val);
  }
  if (type === "mirror" && qty > 1) q.set("q", String(Math.min(4, qty)));
  q.set("from", p.slug);
  return type === "mirror" ? q.toString() : `type=${type}&${q}`;
}
