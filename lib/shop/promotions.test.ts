import { describe, expect, it } from "vitest";
import { DEFAULT_SPEC, fromQuery, toQuery } from "@/lib/mirror";
import { SEED_PRODUCTS } from "./seed";
import { type CartLine, totals } from "./order";
import { priceLine } from "./priceLine";
import { defaultPiece, pieceToQuery } from "./pieces";
import { lowestPrice, priceFor, priced } from "./pricing";
import {
  type Deal, type Promotion, bannerPromotion, bestPromotion, changeTimes, discountOn, percentOff, phaseAt, phaseMoment, promoHeadline,
} from "./promotions";
import { rowToPromotion } from "./promotionRows";
import { DEFAULT_SETTINGS } from "./settings";

// Promotions are applied in priceFor and nowhere else (ADR 0006, CON-79).

const bySlug = (s: string) => SEED_PRODUCTS.find((p) => p.slug === s)!;
const sable = bySlug("miroir-organique-laiton");
const salam = bySlug("neon-salam");
const NOW = new Date("2026-12-20T12:00:00+01:00");
const promo = (p: Partial<Promotion>): Promotion => ({
  id: "p1", name: "Soldes", scope: "all", categories: [], products: [], kind: "percent", value: 10,
  startsAt: "2026-12-01T00:00:00+01:00", endsAt: "2027-01-01T00:00:00+01:00", code: null, active: true, ...p,
});
const deal = (promotions: Promotion[], code?: string, now = NOW): Deal => ({ promotions, now, code });
const product = (p = sable, d?: Deal) => priceFor({ from: "product", product: p, variant: p.variants[0].id }, undefined, d);
const listPrice = (p = sable) => product(p).unit;

describe("discountOn (rounding)", () => {
  it("takes a percent to the nearest whole dirham, per piece", () => {
    expect(discountOn(995, promo({ value: 15 }))).toBe(149);
    expect(discountOn(1000, promo({ value: 10 }))).toBe(100);
  });
  it("takes an amount, never below zero", () => {
    expect(discountOn(1000, promo({ kind: "amount", value: 200 }))).toBe(200);
    expect(discountOn(150, promo({ kind: "amount", value: 200 }))).toBe(150);
  });
});

describe("priceFor with promotions", () => {
  it("without promotions gives exactly today's prices, and no old price", () => {
    const q = product();
    expect(product(sable, deal([]))).toEqual(q);
    expect(q.was).toBeUndefined();
    expect(q.promotion).toBeUndefined();
  });

  it("returns the old price, the new price and the promotion", () => {
    const list = listPrice();
    const q = product(sable, deal([promo({ value: 10 })]));
    const off = Math.round(list * 0.1);
    expect(q).toMatchObject({ was: list, unit: list - off, total: list - off, promotion: { id: "p1", name: "Soldes", code: null, off } });
  });

  it("multiplies the new price by the quantity", () => {
    const q = priceFor({ from: "product", product: sable, variant: sable.variants[0].id, qty: 3 }, undefined, deal([promo({})]));
    expect(q.total).toBe(q.unit * 3);
  });

  it("runs from its start (included) to its end (excluded), only while on", () => {
    const p = promo({ startsAt: "2026-12-20T12:00:00+01:00", endsAt: "2026-12-21T00:00:00+01:00" });
    expect(product(sable, deal([p])).promotion).toBeDefined();
    expect(product(sable, deal([p], undefined, new Date("2026-12-20T11:59:59+01:00"))).promotion).toBeUndefined();
    expect(product(sable, deal([p], undefined, new Date("2026-12-21T00:00:00+01:00"))).promotion).toBeUndefined();
    expect(product(sable, deal([{ ...p, active: false }])).promotion).toBeUndefined();
    // no end: until switched off
    expect(product(sable, deal([promo({ endsAt: null })], undefined, new Date("2030-01-01"))).promotion).toBeDefined();
  });

  it("covers only what it names: a family, chosen products, or made-to-measure", () => {
    const mirrors = promo({ scope: "categories", categories: ["miroirs"] });
    expect(product(sable, deal([mirrors])).promotion).toBeDefined();
    expect(product(salam, deal([mirrors])).promotion).toBeUndefined();
    const chosen = promo({ scope: "products", products: [salam.slug] });
    expect(product(salam, deal([chosen])).promotion).toBeDefined();
    expect(product(sable, deal([chosen])).promotion).toBeUndefined();
    const custom = promo({ scope: "custom" });
    expect(product(sable, deal([custom])).promotion).toBeUndefined();
    expect(priceFor({ from: "studio", spec: { ...DEFAULT_SPEC, qty: 1 } }, undefined, deal([custom])).promotion).toBeDefined();
  });

  it("a family covers a made-to-measure piece of that family too", () => {
    const mirror = { ...DEFAULT_SPEC, qty: 1 };
    expect(priceFor({ from: "studio", spec: mirror }, undefined, deal([promo({ scope: "categories", categories: ["miroirs"] })])).promotion).toBeDefined();
    expect(priceFor({ from: "studio", spec: mirror }, undefined, deal([promo({ scope: "categories", categories: ["neons"] })])).promotion).toBeUndefined();
    const neon = defaultPiece("neon");
    expect(priceFor({ from: "studio", spec: neon }, undefined, deal([promo({ scope: "categories", categories: ["neons"] })])).promotion).toBeDefined();
  });

  it("applies a coded promotion only with its code, case ignored", () => {
    const p = promo({ code: "HIVER26" });
    expect(product(sable, deal([p])).promotion).toBeUndefined();
    expect(product(sable, deal([p], "ETE")).promotion).toBeUndefined();
    expect(product(sable, deal([p], " hiver26 ")).promotion).toMatchObject({ code: "HIVER26" });
  });

  it("never stacks: the single biggest discount on the line wins", () => {
    const list = listPrice();
    const ten = promo({ id: "a", value: 10 });
    const twenty = promo({ id: "b", value: 20, scope: "categories", categories: ["miroirs"] });
    const flat = promo({ id: "c", kind: "amount", value: 50 });
    const q = product(sable, deal([ten, flat, twenty]));
    expect(q.promotion?.id).toBe("b");
    expect(q.unit).toBe(list - Math.round(list * 0.2));
    // on a piece the 20 % does not cover, the next best wins
    expect(product(salam, deal([ten, flat, twenty])).promotion?.id).toBe(Math.round(listPrice(salam) * 0.1) >= 50 ? "a" : "c");
  });

  it("breaks a tie the same way every time: the one ending first, then the lower id", () => {
    const a = promo({ id: "b", value: 10, endsAt: "2026-12-31T00:00:00+01:00" });
    const b = promo({ id: "a", value: 10, endsAt: "2026-12-25T00:00:00+01:00" });
    expect(product(sable, deal([a, b])).promotion?.id).toBe("a");
    expect(product(sable, deal([b, a])).promotion?.id).toBe("a");
    const c = promo({ id: "z", value: 10 });
    const d = promo({ id: "y", value: 10 });
    expect(product(sable, deal([c, d])).promotion?.id).toBe("y");
  });

  it("keeps a made-to-measure range around the new price", () => {
    const spec = { ...DEFAULT_SPEC, qty: 1 };
    const before = priceFor({ from: "studio", spec });
    const after = priceFor({ from: "studio", spec }, undefined, deal([promo({ value: 20 })]));
    expect(after.was).toBe(before.unit);
    expect(after.estimate).toBe(true);
    expect(after.low).toBeLessThanOrEqual(after.total);
    expect(after.high).toBeGreaterThanOrEqual(after.total);
    expect(after.high).toBeLessThan(before.high);
  });
});

describe("bestPromotion", () => {
  it("returns nothing when nothing covers the line", () => {
    expect(bestPromotion([], { category: "miroirs", slug: sable.slug, estimate: false }, 1000, NOW)).toBeNull();
  });
});

describe("rowToPromotion", () => {
  it("reads a database row, and drops a row it cannot trust", () => {
    const row = { id: "u1", name: "Soldes", scope: "categories", categories: ["miroirs", "nope"], products: [], kind: "percent", value: 10, starts_at: "2026-12-01T00:00:00Z", ends_at: null, code: null, active: true };
    expect(rowToPromotion(row)).toEqual({ id: "u1", name: "Soldes", scope: "categories", categories: ["miroirs"], products: [], kind: "percent", value: 10, startsAt: "2026-12-01T00:00:00Z", endsAt: null, code: null, active: true });
    expect(rowToPromotion({ ...row, value: -5 })).toBeNull();
    expect(rowToPromotion({ ...row, scope: "everything" })).toBeNull();
    expect(rowToPromotion(null)).toBeNull();
  });
});

describe("the order keeps the discount", () => {
  const line = (p: Partial<CartLine>): CartLine => ({ id: "x", kind: "product", title: "t", detail: "d", qty: 2, unit: 1, estimate: false, madeToOrder: false, fragile: false, ...p });
  const s = DEFAULT_SETTINGS;

  it("re-prices a catalogue line with the promotion and keeps a copy of it", () => {
    const list = listPrice();
    const r = priceLine(line({ slug: sable.slug, variant: sable.variants[0].id }), SEED_PRODUCTS, s, deal([promo({ value: 10 })]))!;
    expect(r.unit).toBe(list - Math.round(list * 0.1));
    expect(r.was).toBe(list);
    expect(r.promo).toEqual({ id: "p1", name: "Soldes", code: null, off: Math.round(list * 0.1) });
    // the subtotal is what is charged: new price times quantity
    expect(totals([r], "oujda", s).subtotal).toBe(r.unit * 2);
  });

  it("drops a price or promotion the browser made up", () => {
    const r = priceLine(line({ slug: sable.slug, variant: sable.variants[0].id, was: 99999, promo: { id: "fake", name: "x", code: null, off: 5000 } }), SEED_PRODUCTS, s)!;
    expect(r.was).toBeUndefined();
    expect(r.promo).toBeUndefined();
    expect(r.unit).toBe(listPrice());
  });

  it("prices a studio line through priceFor, with or without a promotion", () => {
    const q = toQuery({ ...DEFAULT_SPEC, qty: 1 });
    const spec = { ...fromQuery(new URLSearchParams(q)), qty: 1 };
    const studio = line({ kind: "custom", config: { type: "mirror", query: q } });
    expect(priceLine(studio, SEED_PRODUCTS, s)!.unit).toBe(priceFor({ from: "studio", spec }, s.rates).unit);
    const d = deal([promo({ scope: "custom", value: 15 })]);
    const r = priceLine(studio, SEED_PRODUCTS, s, d)!;
    expect(r.unit).toBe(priceFor({ from: "studio", spec }, s.rates, d).unit);
    expect(r.promo?.off).toBe(r.was! - r.unit);
    const neon = defaultPiece("neon");
    const n = line({ kind: "custom", config: { type: "neon", query: pieceToQuery(neon) } });
    expect(priceLine(n, SEED_PRODUCTS, s)!.unit).toBe(priceFor({ from: "studio", spec: neon }, s.rates).unit);
  });
});

// CON-81: what the site shows, and when it changes on a page that was cached earlier.
describe("changeTimes, phaseAt and phaseMoment", () => {
  const a = promo({ id: "a", startsAt: "2026-12-10T00:00:00Z", endsAt: "2026-12-20T00:00:00Z" });
  const b = promo({ id: "b", startsAt: "2026-12-15T00:00:00Z", endsAt: null });
  const off = promo({ id: "off", active: false, startsAt: "2026-12-12T00:00:00Z" });
  const times = changeTimes([a, b, off]);
  const at = (iso: string) => Date.parse(iso);

  it("lists every start and end of the promotions that are on, once, in order", () => {
    expect(times).toEqual([at("2026-12-10T00:00:00Z"), at("2026-12-15T00:00:00Z"), at("2026-12-20T00:00:00Z")]);
    expect(changeTimes([])).toEqual([]);
  });

  it("counts the changes already passed; a start counts at its exact moment", () => {
    expect(phaseAt(times, at("2026-12-09T23:59:59Z"))).toBe(0);
    expect(phaseAt(times, at("2026-12-10T00:00:00Z"))).toBe(1);
    expect(phaseAt(times, at("2026-12-25T00:00:00Z"))).toBe(3);
  });

  it("gives a moment inside each phase that prices exactly as the real clock would", () => {
    for (const iso of ["2026-12-01T00:00:00Z", "2026-12-11T00:00:00Z", "2026-12-16T00:00:00Z", "2026-12-21T00:00:00Z"]) {
      const real = new Date(iso);
      const stand = phaseMoment(times, phaseAt(times, real.getTime()));
      const q = (now: Date) => product(sable, deal([a, b, off], undefined, now));
      expect(q(stand)).toEqual(q(real));
    }
  });
});

describe("bannerPromotion and promoHeadline", () => {
  const all = promo({ id: "all", value: 10, endsAt: "2026-12-31T23:00:00Z" });
  const mirrors = promo({ id: "mir", scope: "categories", categories: ["miroirs"], value: 20, endsAt: "2026-12-25T00:00:00+01:00" });
  const coded = promo({ id: "code", code: "VIP", value: 50 });

  it("shows the public promotion running now that ends first, never a coded one", () => {
    expect(bannerPromotion([all, mirrors, coded], NOW)?.id).toBe("mir");
    expect(bannerPromotion([coded], NOW)).toBeNull();
    expect(bannerPromotion([all], new Date("2027-02-01T00:00:00Z"))).toBeNull();
  });

  it("says what is off, on what, and until when, in French and English", () => {
    expect(promoHeadline(mirrors, "fr")).toBe("−20 % sur les miroirs, jusqu’au 24 décembre");
    expect(promoHeadline(mirrors, "en")).toBe("20% off mirrors, until 24 December");
    expect(promoHeadline(promo({ kind: "amount", value: 200, endsAt: null }), "fr")).toBe("−200 DH sur toute la boutique");
    expect(promoHeadline(promo({ scope: "custom", endsAt: null }), "en")).toBe("10% off made-to-measure pieces");
    expect(promoHeadline(promo({ scope: "products", products: ["x"], endsAt: null }), "fr")).toBe("−10 % sur une sélection de pièces");
  });
});

describe("percentOff (the badge)", () => {
  it("is the share taken off the list price, rounded", () => {
    expect(percentOff(995, 846)).toBe(15);
    expect(percentOff(1000, 1000)).toBe(0);
    expect(percentOff(0, 0)).toBe(0);
  });
});

describe("lowestPrice (the card's from price)", () => {
  it("is the cheapest size at list price, and the cheapest after the promotion when one runs", () => {
    const list = Math.min(...sable.variants.map((v) => v.price));
    expect(lowestPrice(priced(sable)).unit).toBe(list);
    expect(lowestPrice(priced(sable)).was).toBeUndefined();
    const q = lowestPrice(priced(sable), undefined, deal([promo({ value: 10 })]));
    expect(q.was).toBe(list);
    expect(q.unit).toBe(list - Math.round(list / 10));
  });
});
