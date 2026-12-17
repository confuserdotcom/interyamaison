// CON-279: the checkout's server answer when the catalogue cannot be read. A real product missing
// from the stand-in test catalogue is not "gone": the client is asked to try again.

import { describe, expect, it, vi } from "vitest";
import { SEED_PRODUCTS } from "./catalog";
import { DEFAULT_SETTINGS } from "./settings";

const catalogue = vi.hoisted(() => ({ unreadable: true }));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/requests/rate", () => ({ overLimit: async () => false }));
vi.mock("@/lib/shop/data", async () => {
  const { SEED_PRODUCTS: products } = await import("./catalog");
  const { DEFAULT_SETTINGS: s } = await import("./settings");
  return {
    getCatalogue: async () => ({ products, unreadable: catalogue.unreadable }),
    getShopSettings: async () => s,
    getPromotions: async () => [],
  };
});

const seed = SEED_PRODUCTS[0];
// a product the real catalogue sells and the test catalogue does not
const order = {
  lines: [{
    id: "real", kind: "product", slug: "only-in-the-real-catalogue", variant: seed.variants[0].id, title: seed.name, detail: "",
    qty: 1, unit: 1, estimate: false, madeToOrder: false, fragile: false,
  }],
  name: "Salma B.", phone: "0612345678", city: "Oujda", zone: DEFAULT_SETTINGS.zones[0].id, payment: "cod", lang: "fr",
};

describe("placeOrder", () => {
  it("answers with its \"try again\" error, not \"gone\", when the catalogue is unreadable", async () => {
    catalogue.unreadable = true;
    const { placeOrder } = await import("@/app/[lang]/commande/actions");
    expect(await placeOrder(order)).toEqual({ ok: false, errors: { server: true } });
  });

  it("still answers \"gone\" for a product the catalogue it read does not sell (CON-99)", async () => {
    catalogue.unreadable = false;
    const { placeOrder } = await import("@/app/[lang]/commande/actions");
    expect(await placeOrder(order)).toEqual({ ok: false, errors: { gone: true } });
  });
});
