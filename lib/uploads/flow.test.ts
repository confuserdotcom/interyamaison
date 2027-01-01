import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "@/lib/shop/seed";
import { type CartLine } from "@/lib/shop/order";
import { priceLine } from "@/lib/shop/priceLine";
import { pieceFromQuery } from "@/lib/shop/pieces";
import { priced } from "@/lib/shop/pricing";
import { DEFAULT_SETTINGS } from "@/lib/shop/settings";

// CON-209: a client photo travels by its site address; old public addresses keep working
const PATH = "2026-12-10/0b6f6a4e-3c2d-4a1b-9e8f-7a6b5c4d3e2f.png";
const LEGACY = `https://abcd.supabase.co/storage/v1/object/public/uploads/${PATH}`;

describe("client photos through the studio and the order", () => {
  it("an old studio link opens on the photo's site address", () => {
    const art = pieceFromQuery("art", new URLSearchParams({ img: LEGACY }));
    expect("image" in art && art.image).toBe(`/api/photo/${PATH}`);
  });

  const p = SEED_PRODUCTS[0];
  const line = (upload?: string): CartLine => ({
    id: "x", kind: "product", slug: p.slug, variant: p.variants[0].id, title: "", detail: "", qty: 1, unit: 1,
    estimate: false, madeToOrder: false, fragile: false, upload,
  });

  it("an order line keeps a client photo by its site address", () => {
    expect(priceLine(line(LEGACY), [priced(p)], DEFAULT_SETTINGS)?.upload).toBe(`/api/photo/${PATH}`);
  });
  it("an order line drops any other address the browser sent", () => {
    const out = priceLine(line("https://evil.example/x.jpg"), [priced(p)], DEFAULT_SETTINGS);
    expect(out).not.toBeNull();
    expect(out!.upload).toBeUndefined();
  });
});
