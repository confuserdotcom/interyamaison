// CON-279: when the catalogue cannot be read (database down, nothing cached), the test catalogue
// stands in for browsing, but a real product missing from it is not "no longer sold". The cart
// marks no line gone, and the checkout answers "try again", not "gone".

import { beforeEach, describe, expect, it, vi } from "vitest";
import { isShown } from "./catalog";
import { SEED_PRODUCTS } from "./seed";
import { cartLines } from "./cartLines";
import type { CartLine } from "./order";
import { priced } from "./pricing";
import { DEFAULT_SETTINGS } from "./settings";

const db = vi.hoisted(() => ({ result: { data: null as unknown, error: null as { message: string } | null } }));

// the products query, as supabase-js chains it; it resolves to whatever the test puts in `db`
vi.mock("@/lib/supabase/public", () => {
  const chain: Record<string, unknown> = {};
  for (const k of ["from", "select", "eq", "order"]) chain[k] = () => chain;
  chain.abortSignal = () => Promise.resolve(db.result);
  return { supabasePublic: () => chain };
});
// no Next.js cache in a unit test: every call reads the database, so the cache is empty
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));

const PRODUCTS = SEED_PRODUCTS.map(priced);
const seed = SEED_PRODUCTS[0];
const line = (over: Partial<CartLine> = {}): CartLine => ({
  id: "a", kind: "product", slug: seed.slug, variant: seed.variants[0].id, title: seed.name, detail: "",
  qty: 1, unit: 1, estimate: false, madeToOrder: false, fragile: false, ...over,
});
// a product the real catalogue sells and the test catalogue does not
const realOnly = line({ id: "real", slug: "only-in-the-real-catalogue" });

describe("getCatalogue", () => {
  beforeEach(() => { vi.spyOn(console, "warn").mockImplementation(() => {}); });

  it("says unreadable when the products query fails, and stands in with the test catalogue", async () => {
    db.result = { data: null, error: { message: "timeout" } };
    const { getCatalogue } = await import("./data");
    expect(await getCatalogue()).toEqual({ products: SEED_PRODUCTS.filter((p) => isShown(p.category)), unreadable: true });
  });

  it("an empty table is not unreadable: the test catalogue is the shop", async () => {
    db.result = { data: [], error: null };
    const { getCatalogue } = await import("./data");
    expect(await getCatalogue()).toEqual({ products: SEED_PRODUCTS.filter((p) => isShown(p.category)), unreadable: false });
  });
});

describe("the cart's lines", () => {
  it("when the catalogue is unreadable, no line is marked gone and each stays as stored", () => {
    const lines = [realOnly, line()];
    const out = cartLines(lines, true, PRODUCTS, DEFAULT_SETTINGS);
    expect(out.some((l) => l.gone)).toBe(false);
    expect(out).toEqual(lines);
  });

  it("when it was read, a product it does not sell is still marked gone (CON-106)", () => {
    const out = cartLines([realOnly], false, PRODUCTS, DEFAULT_SETTINGS);
    expect(out[0].gone).toBe(true);
  });
});
