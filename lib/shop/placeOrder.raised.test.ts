// CON-420: a price that went up while the checkout was open. The order is held until the client has
// agreed to the new total; a lower one goes through; an attempt already stored is never asked again.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { totals, wentUp } from "./order";
import { SEED_PRODUCTS } from "./seed";
import { DEFAULT_SETTINGS } from "./settings";

const db = vi.hoisted(() => ({ inserts: 0, first: null as string | null }));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/requests/rate", () => ({ overLimit: async () => false }));
vi.mock("@/lib/integrations/email", () => ({ emailSender: () => null }));
vi.mock("@/lib/server/privileged/configured", () => ({ serviceConfigured: () => true }));
vi.mock("@/lib/server/privileged/shopOrders", () => ({
  insertShopOrder: async () => {
    db.inserts++;
    return { error: db.first ? { code: "23505", message: "shop_orders_idempotency_key_unique" } : null };
  },
  shopOrderRefByKey: async () => db.first,
  saveLead: async () => true,
}));
vi.mock("@/lib/shop/data", async () => {
  const { SEED_PRODUCTS: products } = await import("./seed");
  const { DEFAULT_SETTINGS: s } = await import("./settings");
  return { getCatalogue: async () => ({ products, unreadable: false }), getShopSettings: async () => s, getPromotions: async () => [] };
});

const seed = SEED_PRODUCTS[0];
const line = {
  id: "a", kind: "product" as const, slug: seed.slug, variant: seed.variants[0].id, title: seed.name, detail: "",
  qty: 1, unit: 1, estimate: false, madeToOrder: false, fragile: false,
};
const order = {
  lines: [line], name: "Salma B.", phone: "0612345678", city: "Oujda", zone: DEFAULT_SETTINGS.zones[0].id,
  payment: "transfer", lang: "fr", key: "7d1f0a52-6f0e-4c55-9a43-0d3a2f1c9b10",
};
const place = async (more: object) => (await import("@/app/[lang]/commande/actions")).placeOrder({ ...order, ...more });

describe("placeOrder when the total changed", () => {
  let total = 0;
  beforeEach(async () => {
    db.inserts = 0;
    db.first = null;
    const r = await place({});
    if (!r.ok) throw new Error(`the test order is refused: ${JSON.stringify(r)}`);
    total = r.totals.total;
    db.inserts = 0;
  });

  it("holds the order and gives the new total when it is more than the client saw", async () => {
    expect(await place({ seen: total - 100 })).toEqual({ ok: false, errors: { raised: true }, total });
    expect(db.inserts).toBe(0);
  });

  it("stores it once the client has agreed to that total", async () => {
    expect(await place({ seen: total })).toMatchObject({ ok: true, totals: { total } });
    expect(db.inserts).toBe(1);
  });

  it("stores a lower total without asking, at the server's price", async () => {
    expect(await place({ seen: total + 100 })).toMatchObject({ ok: true, totals: { total } });
  });

  it("gives back the first order when this attempt was already stored", async () => {
    db.first = "INT-7K3QXA4M9P";
    expect(await place({ seen: total - 100 })).toMatchObject({ ok: true, ref: "INT-7K3QXA4M9P" });
  });
});

describe("wentUp", () => {
  it("compares centimes, so a rounding tail never holds an order", () => {
    expect(wentUp(0.1 + 0.2, 0.3)).toBe(false);
    expect(wentUp(100.01, 100)).toBe(true);
    expect(wentUp(100, undefined)).toBe(false);
  });
  it("agrees with totals() on an unchanged order", () => {
    const t = totals([{ ...line, unit: 1890 }], DEFAULT_SETTINGS.zones[0].id, DEFAULT_SETTINGS);
    expect(wentUp(t.total, t.total)).toBe(false);
  });
});
