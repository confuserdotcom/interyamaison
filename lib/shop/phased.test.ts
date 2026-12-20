import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "./catalog";
import { phasedPrices } from "./phased";
import { priceInPhase } from "./phasePrice";
import { lowestPrice, priceFor, priced } from "./pricing";
import { type Promotion, changeTimes, phaseAt, phaseMoment } from "./promotions";

// The cards used to run priceFor in the browser with the deal of the phase they were in (CON-81).
// They now get one price per phase from the server (CON-352). Same prices, phase by phase.

const bySlug = (s: string) => priced(SEED_PRODUCTS.find((p) => p.slug === s)!);
const sable = bySlug("miroir-organique-laiton");
const promo = (p: Partial<Promotion>): Promotion => ({
  id: "p1", name: "Soldes", scope: "all", categories: [], products: [], kind: "percent", value: 10,
  startsAt: "2026-12-10T00:00:00+01:00", endsAt: "2026-12-20T00:00:00+01:00", code: null, active: true, ...p,
});

/** what the old browser-side CardPrice showed at moment `t` */
const before = (promotions: Promotion[], t: Date, variant?: string) => {
  const times = changeTimes(promotions);
  const deal = promotions.length ? { promotions, now: phaseMoment(times, phaseAt(times, t.getTime())) } : undefined;
  const q = variant ? priceFor({ from: "product", product: sable, variant }, undefined, deal) : lowestPrice(sable, undefined, deal);
  return q.was ? { unit: q.unit, was: q.was } : { unit: q.unit };
};
const now = (promotions: Promotion[], t: Date, variant?: string) =>
  priceInPhase(phasedPrices(sable, promotions, variant), phaseAt(changeTimes(promotions), t.getTime()));

const MOMENTS = ["2026-12-01T00:00:00+01:00", "2026-12-10T00:00:00+01:00", "2026-12-15T12:00:00+01:00", "2026-12-18T00:00:00+01:00", "2026-12-20T00:00:00+01:00", "2027-02-01T00:00:00+01:00"].map((s) => new Date(s));

describe("phasedPrices", () => {
  it("is one list price when there is no promotion", () => {
    const list = lowestPrice(sable);
    expect(phasedPrices(sable, [])).toEqual([{ unit: list.unit }]);
  });

  it("is list, then discounted, then list again around one promotion", () => {
    const list = lowestPrice(sable).unit;
    const [a, b, c] = phasedPrices(sable, [promo({})]);
    expect(a).toEqual({ unit: list });
    expect(b).toEqual({ unit: list - Math.round(list * 0.1), was: list });
    expect(c).toEqual({ unit: list });
  });

  it("gives at every moment what priceFor gave in the browser, overlapping promotions and sizes included", () => {
    const promos = [promo({}), promo({ id: "p2", kind: "amount", value: 150, startsAt: "2026-12-15T00:00:00+01:00", endsAt: null }), promo({ id: "p3", value: 30, active: false })];
    for (const set of [[], promos.slice(0, 1), promos]) {
      for (const t of MOMENTS) {
        expect(now(set, t)).toEqual(before(set, t));
        for (const v of sable.variants) expect(now(set, t, v.id)).toEqual(before(set, t, v.id));
      }
    }
  });

  it("keeps the last price for a phase past the end", () => {
    expect(priceInPhase([{ unit: 1 }, { unit: 2 }], 7)).toEqual({ unit: 2 });
  });
});
