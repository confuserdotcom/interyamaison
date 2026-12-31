// Property tests for the money path the server runs at checkout (CON-98):
// browser line -> priceLine -> priceFor -> totals. Each test throws many generated
// inputs at the real functions and checks rules that must hold for every one of them.
//
// No library: a small seeded generator is enough here, and a failure prints the seed
// and the input, so it can be replayed by hand. Change SEED to explore; keep it fixed
// in the repo so the test is the same on every run.

import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "./seed";
<<<<<<< origin/main
import { type CartLine, priceLine, totals } from "./order";
||||||| 8b8a5799
import { type CartLine, priceLine, totals } from "./order";
import { type Priced, priced, priceFor } from "./pricing";
=======
import { type CartLine, totals } from "./order";
import { priceLine } from "./priceLine";
>>>>>>> HEAD
import { MIRROR_MIN_M2, type Priced, priced, priceFor } from "./pricing";
import { type Promotion, discountOn } from "./promotions";
import { DEFAULT_SETTINGS } from "./settings";

const SEED = 98;
const RUNS = 400;

/** mulberry32: tiny, seeded, good enough to spread inputs */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type R = () => number;
const int = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const oneOf = <T,>(r: R, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];

/** numbers a hostile or broken link could carry, plus ordinary ones */
const HOSTILE = ["", "0", "-1", "-500", "1e9", "NaN", "Infinity", "-Infinity", "0.0001", "12.5", "abc", "1e-9", "999999", "2", "7"];
const number = (r: R) => (r() < 0.5 ? oneOf(r, HOSTILE) : String(int(r, 10, 400)));

function mirrorQuery(r: R) {
  const q = new URLSearchParams();
  const put = (k: string, v: string) => r() < 0.85 && q.set(k, v);
  put("s", oneOf(r, ["rect", "round", "arch", "oval", "organic", "sun", "custom", "nope"]));
  put("w", number(r));
  put("h", number(r));
  put("f", oneOf(r, ["brass", "oak", "walnut", "black", "none", "gold"]));
  put("t", oneOf(r, ["thin", "regular", "wide", "x"]));
  put("g", oneOf(r, ["clear", "bronze", "smoked", "ruby"]));
  put("b", oneOf(r, ["0", "1"]));
  put("l", oneOf(r, ["none", "back", "front", "both", "z"]));
  put("fog", oneOf(r, ["0", "1"]));
  put("q", number(r));
  return q.toString();
}

function pieceQuery(r: R, kind: "neon" | "art" | "wood" | "wallpaper") {
  const q = new URLSearchParams();
  q.set("w", number(r));
  q.set("h", number(r));
  if (kind === "neon") {
    q.set("text", oneOf(r, ["", " ", "Interya", "a\nb\nc", "x".repeat(200), "<script>"]));
    q.set("color", oneOf(r, ["rgb", "ff0000", "warm", "zz"]));
    q.set("backing", oneOf(r, ["clear", "cut", "black", "?"]));
    if (r() < 0.5) q.set("out", "1");
  }
  if (kind === "art") q.set("frame", oneOf(r, ["none", "black", "oak", "?"]));
  if (kind === "wood") { q.set("style", oneOf(r, ["slats", "screen", "panel", "?"])); q.set("wood", oneOf(r, ["oak", "walnut", "?"])); }
  if (kind === "wallpaper") { q.set("area", number(r)); q.set("pattern", oneOf(r, ["custom", "?"])); if (r() < 0.5) q.set("pose", "0"); }
  return q.toString();
}

const PRODUCTS: Priced[] = SEED_PRODUCTS.map(priced);

/** a line as a browser could send it: valid, stale, or forged */
function browserLine(r: R, i: number): CartLine {
  const base = { id: `l${i}`, title: "t", detail: "d", qty: int(r, 1, 20), unit: oneOf(r, [0, 1, 999999]), estimate: r() < 0.5, madeToOrder: r() < 0.5, fragile: r() < 0.5 };
  if (r() < 0.5) {
    const p = oneOf(r, SEED_PRODUCTS);
    const variant = r() < 0.8 ? oneOf(r, p.variants).id : "forged";
    const finish = p.finishes?.length && r() < 0.6 ? oneOf(r, p.finishes).id : r() < 0.2 ? "forged" : undefined;
    return { ...base, kind: "product", slug: r() < 0.95 ? p.slug : "no-such-piece", variant, finish };
  }
  const type = oneOf(r, ["mirror", "neon", "art", "wood", "wallpaper"] as const);
  return { ...base, kind: "custom", config: { type, query: type === "mirror" ? mirrorQuery(r) : pieceQuery(r, type) } };
}

function promotion(r: R, i: number): Promotion {
  const kind = oneOf(r, ["percent", "amount"] as const);
  return {
    id: `p${i}`, name: `P${i}`, scope: oneOf(r, ["all", "categories", "products", "custom"] as const),
    categories: [oneOf(r, ["miroirs", "neons", "bois", "papier-peint", "tableaux", "sur-mesure"] as const)],
    products: [oneOf(r, SEED_PRODUCTS).slug],
    kind, value: kind === "percent" ? int(r, 1, 90) : int(r, 1, 3000),
    startsAt: "2026-01-01T00:00:00Z", endsAt: r() < 0.5 ? null : "2027-01-01T00:00:00Z",
    code: r() < 0.3 ? "CODE" : null, active: r() < 0.9,
  };
}

const NOW = new Date("2026-06-01T12:00:00Z");
const isWhole = (n: number) => Number.isInteger(n) && n >= 0;

describe("checkout money: rules that hold for every line a browser can send", () => {
  it("every priced line has a whole, non-negative, finite unit, and never keeps the browser's price", () => {
    const r = rng(SEED);
    for (let i = 0; i < RUNS; i++) {
      const sent = browserLine(r, i);
      const promos = Array.from({ length: int(r, 0, 3) }, (_, k) => promotion(r, k));
      const out = priceLine(sent, PRODUCTS, DEFAULT_SETTINGS, { promotions: promos, now: NOW, code: r() < 0.5 ? "code" : undefined });
      if (!out) continue;
      const ctx = JSON.stringify({ seed: SEED, i, sent });
      expect(isWhole(out.unit), ctx).toBe(true);
      expect(out.qty, ctx).toBe(sent.qty);
      if (out.promo) {
        expect(out.was, ctx).toBeDefined();
        expect(out.unit + out.promo.off, ctx).toBe(out.was);
        expect(out.unit, ctx).toBeLessThan(out.was!);
      } else {
        expect(out.was, ctx).toBeUndefined();
      }
      // the same line priced without promotions is the list price
      const list = priceLine(sent, PRODUCTS, DEFAULT_SETTINGS);
      expect(list?.unit, ctx).toBe(out.was ?? out.unit);
    }
  });

  it("a made-to-measure estimate is never below its family's minimum before promotions", () => {
    const r = rng(SEED + 1);
    const mins = { mirror: DEFAULT_SETTINGS.rates.mirror.m2.clear * MIRROR_MIN_M2, neon: DEFAULT_SETTINGS.rates.neon.min, art: DEFAULT_SETTINGS.rates.art.min, wood: DEFAULT_SETTINGS.rates.wood.min, wallpaper: DEFAULT_SETTINGS.rates.wallpaper.min };
    for (let i = 0; i < RUNS; i++) {
      const sent = browserLine(r, i);
      if (sent.kind !== "custom") continue;
      const out = priceLine(sent, PRODUCTS, DEFAULT_SETTINGS)!;
      // roundPrice can take 10 off a price at or above 300
      expect(out.unit, JSON.stringify(sent)).toBeGreaterThanOrEqual(mins[sent.config!.type] - 10);
    }
  });

  it("totals add up: subtotal is the sum of lines, total = subtotal + delivery, deposit + balance = total", () => {
    const r = rng(SEED + 2);
    for (let i = 0; i < RUNS; i++) {
      const lines = Array.from({ length: int(r, 1, 6) }, (_, k) => priceLine(browserLine(r, k), PRODUCTS, DEFAULT_SETTINGS)).filter((l): l is CartLine => !!l);
      if (!lines.length) continue;
      const zone = oneOf(r, DEFAULT_SETTINGS.zones).id;
      const t = totals(lines, zone, DEFAULT_SETTINGS);
      const ctx = JSON.stringify({ i, zone, lines: lines.map((l) => [l.unit, l.qty]) });
      expect(t.subtotal, ctx).toBe(lines.reduce((n, l) => n + l.unit * l.qty, 0));
      expect(t.total, ctx).toBe(t.subtotal + t.delivery);
      expect(t.deposit + t.balance, ctx).toBe(t.total);
      expect(t.deposit % 10, ctx).toBe(0);
      expect(t.deposit, ctx).toBeLessThanOrEqual(t.total);
      expect(t.balance, ctx).toBeGreaterThanOrEqual(0);
      expect(t.deposit > 0, ctx).toBe(lines.some((l) => l.madeToOrder) && t.total > 0);
    }
  });
});

describe("promotions: rules for every price and promotion", () => {
  it("a discount is whole, never negative, never more than the price", () => {
    const r = rng(SEED + 3);
    for (let i = 0; i < RUNS * 5; i++) {
      const unit = int(r, 0, 50_000);
      const kind = oneOf(r, ["percent", "amount"] as const);
      const value = kind === "percent" ? int(r, 1, 90) : int(r, 1, 60_000);
      const off = discountOn(unit, { kind, value });
      expect(isWhole(off)).toBe(true);
      expect(off).toBeLessThanOrEqual(unit);
      // percent promotions are capped at 90: a percent never takes a whole price away
      if (kind === "percent" && unit >= 10) expect(unit - off).toBeGreaterThan(0);
    }
  });

  it("a promotion never raises a price, and only the best one applies", () => {
    const r = rng(SEED + 4);
    for (let i = 0; i < RUNS; i++) {
      const p = oneOf(r, PRODUCTS);
      const v = oneOf(r, p.variants).id;
      const promos = Array.from({ length: int(r, 1, 4) }, (_, k) => promotion(r, k));
      const list = priceFor({ from: "product", product: p, variant: v });
      const q = priceFor({ from: "product", product: p, variant: v }, undefined, { promotions: promos, now: NOW, code: "CODE" });
      expect(q.unit).toBeLessThanOrEqual(list.unit);
      // no stacking: each promotion alone never beats the one chosen
      for (const one of promos) {
        const alone = priceFor({ from: "product", product: p, variant: v }, undefined, { promotions: [one], now: NOW, code: "CODE" });
        expect(q.unit).toBeLessThanOrEqual(alone.unit);
      }
    }
  });
});
