import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "./seed";
import { onQuote } from "@/lib/shop/catalog";
import { DEFAULT_RATES } from "./pricing";
import { type PromoForm, TURN_WINDOW_MS, WARN_PERCENT, parsePromoForm, previewPromo, promoStatus, splitByStatus, turnedSince } from "./promoAdmin";
import type { Promotion } from "./promotions";

const base: Promotion = {
  id: "p1", name: "Soldes", scope: "all", categories: [], products: [], kind: "percent", value: 10,
  startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-31T00:00:00Z", code: null, active: true,
};
const now = new Date("2026-12-10T12:00:00Z");

describe("promoStatus", () => {
  it("running, scheduled, ended or off, from the clock and the switch", () => {
    expect(promoStatus(base, now)).toBe("running");
    expect(promoStatus({ ...base, startsAt: "2026-12-20T00:00:00Z" }, now)).toBe("scheduled");
    expect(promoStatus({ ...base, endsAt: "2026-12-10T12:00:00Z" }, now)).toBe("ended");
    expect(promoStatus({ ...base, endsAt: null }, now)).toBe("running");
    // switched off wins over the dates, except that an ended one stays ended
    expect(promoStatus({ ...base, active: false }, now)).toBe("off");
    expect(promoStatus({ ...base, active: false, endsAt: "2026-12-02T00:00:00Z" }, now)).toBe("ended");
  });

  it("splits a list into the three tabs, running first by end, scheduled by start, ended newest first", () => {
    const list = [
      { ...base, id: "a", endsAt: "2026-12-30T00:00:00Z" },
      { ...base, id: "b", endsAt: "2026-12-20T00:00:00Z" },
      { ...base, id: "c", startsAt: "2027-01-05T00:00:00Z", endsAt: null },
      { ...base, id: "d", startsAt: "2026-12-15T00:00:00Z", endsAt: null },
      { ...base, id: "e", endsAt: "2026-12-05T00:00:00Z" },
      { ...base, id: "f", endsAt: "2026-12-08T00:00:00Z" },
      { ...base, id: "g", active: false },
    ];
    const s = splitByStatus(list, now);
    expect(s.running.map((p) => p.id)).toEqual(["b", "a"]);
    expect(s.scheduled.map((p) => p.id)).toEqual(["d", "c"]);
    expect(s.ended.map((p) => p.id)).toEqual(["g", "f", "e"]);
  });
});

describe("turnedSince (the hourly shop refresh)", () => {
  const since = new Date(now.getTime() - TURN_WINDOW_MS);
  it("is true when a start or an end passed inside the window, the window's own start excluded", () => {
    expect(turnedSince([{ starts_at: "2026-12-10T11:30:00Z", ends_at: null }], since, now)).toBe(true);
    expect(turnedSince([{ starts_at: "2026-12-01T00:00:00Z", ends_at: "2026-12-10T12:00:00Z" }], since, now)).toBe(true);
    expect(turnedSince([{ starts_at: since.toISOString(), ends_at: null }], since, now)).toBe(false);
    expect(turnedSince([{ starts_at: "2026-12-10T12:30:00Z", ends_at: null }, { starts_at: "2026-12-01T00:00:00Z", ends_at: "2026-12-31T00:00:00Z" }], since, now)).toBe(false);
    expect(turnedSince([], since, now)).toBe(false);
  });
});

const form = (over: Partial<PromoForm> = {}): PromoForm => ({
  name: "Soldes d'hiver", scope: "all", categories: [], products: [], kind: "percent", value: "15",
  startsAt: "2026-12-20T00:00", endsAt: "2027-01-05T00:00", code: "", ...over,
});

describe("parsePromoForm", () => {
  it("turns the form into a row, with the atelier's clock (the zone's own rules: UTC+1 in July 2026)", () => {
    const r = parsePromoForm(form({ name: "  Soldes   d'été ", startsAt: "2026-07-01T00:00", endsAt: "2026-07-15T00:00" }), "fr");
    expect(r).toEqual({
      ok: true,
      row: { name: "Soldes d'été", scope: "all", categories: [], products: [], kind: "percent", value: 15, starts_at: "2026-06-30T23:00:00.000Z", ends_at: "2026-07-14T23:00:00.000Z", code: null },
    });
  });

  it("keeps only the list the scope needs, and an upper-case code", () => {
    const r = parsePromoForm(form({ scope: "categories", categories: ["miroirs"], products: ["x"], code: " hiver26 ", endsAt: "" }), "fr");
    expect(r.ok && r.row).toMatchObject({ categories: ["miroirs"], products: [], code: "HIVER26", ends_at: null });
  });

  it("says what is wrong, field by field, in the reader's language", () => {
    const r = parsePromoForm(form({ name: " ", value: "0", endsAt: "2026-12-19T00:00", code: "a b" }), "fr");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual(["code", "endsAt", "name", "value"]);
    const en = parsePromoForm(form({ scope: "products", products: [] }), "en");
    expect(!en.ok && en.errors.products).toMatch(/at least one/i);
    expect(!parsePromoForm(form({ value: "91" }), "fr").ok).toBe(true);
    expect(!parsePromoForm(form({ value: "12,5" }), "fr").ok).toBe(false);
    expect(!parsePromoForm(form({ scope: "categories", categories: ["nope"] }), "fr").ok).toBe(true);
  });
});

describe("previewPromo", () => {
  it("lists the products it covers, cheapest size before and after, with priceFor", () => {
    const pv = previewPromo({ ...base, scope: "categories", categories: ["miroirs"], value: 20 }, SEED_PRODUCTS, DEFAULT_RATES);
    const mirrors = SEED_PRODUCTS.filter((p) => p.category === "miroirs" && p.active !== false && !onQuote(p));
    expect(pv.rows.map((r) => r.slug).sort()).toEqual(mirrors.map((p) => p.slug).sort());
    for (const r of pv.rows) expect(r.after).toBe(r.before - Math.round(r.before * 0.2));
    expect(pv.custom).toBe(true);
    expect(pv.maxPercent).toBe(20);
    expect(pv.warn).toBe(false);
  });

  it("ignores the dates, the switch and the code: it shows what the promotion would do", () => {
    const pv = previewPromo({ ...base, active: false, code: "HIVER", startsAt: "2030-01-01T00:00:00Z", endsAt: null }, SEED_PRODUCTS, DEFAULT_RATES);
    expect(pv.rows.length).toBe(SEED_PRODUCTS.filter((p) => p.active !== false && !onQuote(p)).length);
  });

  it(`warns from ${WARN_PERCENT} % off, and for an amount that takes as much off the cheapest piece`, () => {
    expect(previewPromo({ ...base, value: WARN_PERCENT }, SEED_PRODUCTS, DEFAULT_RATES).warn).toBe(true);
    const cheapest = Math.min(...SEED_PRODUCTS.filter((p) => !onQuote(p)).flatMap((p) => p.variants.map((v) => v.price)));
    expect(previewPromo({ ...base, kind: "amount", value: Math.ceil(cheapest * 0.3) }, SEED_PRODUCTS, DEFAULT_RATES).warn).toBe(true);
    expect(previewPromo({ ...base, kind: "amount", value: 1 }, SEED_PRODUCTS, DEFAULT_RATES).warn).toBe(false);
  });

  it("covers only the chosen products; made-to-measure only for its own scope", () => {
    const slug = SEED_PRODUCTS[0].slug;
    const pv = previewPromo({ ...base, scope: "products", products: [slug] }, SEED_PRODUCTS, DEFAULT_RATES);
    expect(pv.rows.map((r) => r.slug)).toEqual([slug]);
    expect(pv.custom).toBe(false);
    const custom = previewPromo({ ...base, scope: "custom" }, SEED_PRODUCTS, DEFAULT_RATES);
    expect(custom.rows).toEqual([]);
    expect(custom.custom).toBe(true);
  });
});
