import { describe, expect, it } from "vitest";
import { DEFAULT_SPEC, fromQuery, toQuery } from "@/lib/mirror";
import { parseProduct, toValues } from "@/lib/admin/productForm";
import { cmiHash, readCmiCallback } from "@/lib/payments/cmi";
import { categoryIds, onQuote } from "./catalog";
import { SEED_PRODUCTS } from "./seed";
import { type CartLine, ORDER_REF, allowedPayments, orderRef, priceLine, totals } from "./order";
import { defaultPiece, pieceFromQuery, pieceToQuery } from "./pieces";
import { DEFAULT_RATES, mirrorEstimate, pieceEstimate, roundDeposit, roundPrice } from "./pricing";
import { DEFAULT_SETTINGS, mergeDeep } from "./settings";

const line = (p: Partial<CartLine>): CartLine => ({
  id: "x", kind: "product", title: "t", detail: "d", qty: 1, unit: 1, estimate: false, madeToOrder: false, fragile: false, ...p,
});

describe("catalogue", () => {
  it("has unique slugs, valid families and prices: every size has one, or none has (on quote)", () => {
    const slugs = SEED_PRODUCTS.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const p of SEED_PRODUCTS) {
      expect(categoryIds).toContain(p.category);
      expect(p.variants.length).toBeGreaterThan(0);
      if (!onQuote(p)) for (const v of p.variants) expect(v.price).toBeGreaterThan(0);
      expect(p.images.length).toBeGreaterThan(0);
    }
  });
  it("covers every family", () => {
    for (const c of categoryIds) expect(SEED_PRODUCTS.some((p) => p.category === c)).toBe(true);
  });
});

describe("pricing", () => {
  it("rounds like a shop", () => {
    expect(roundPrice(1234)).toBe(1220);
    expect(roundPrice(150)).toBe(150);
  });
  it("rounds a deposit to the nearest 10 DH, not to the shop's 0 or 90 (CON-193)", () => {
    expect(roundDeposit(1560, 0.3)).toBe(470); // a price would be 460
    expect(roundDeposit(1234, 0.3)).toBe(370);
    expect(roundDeposit(1250, 0.5)).toBe(630); // a half goes up
    expect(roundDeposit(1200, 0)).toBe(0);
    expect(roundDeposit(1200, 1)).toBe(1200);
  });
  it("prices a bigger mirror higher, and LED and frames add to it", () => {
    const small = mirrorEstimate({ ...DEFAULT_SPEC, width: 50, height: 70 });
    const big = mirrorEstimate({ ...DEFAULT_SPEC, width: 100, height: 160 });
    expect(big.price).toBeGreaterThan(small.price);
    const led = mirrorEstimate({ ...DEFAULT_SPEC, led: "back" });
    expect(led.price).toBeGreaterThan(mirrorEstimate(DEFAULT_SPEC).price);
    expect(small.low).toBeLessThan(small.price);
    expect(small.high).toBeGreaterThan(small.price);
  });
  it("cuts a capsule at the oval's rate and a wavy outline at the organic one (owner, 2026-12-17, CON-158)", () => {
    const at = (r: Partial<typeof DEFAULT_RATES.mirror.shapeExtra>) =>
      ({ ...DEFAULT_RATES, mirror: { ...DEFAULT_RATES.mirror, shapeExtra: { ...DEFAULT_RATES.mirror.shapeExtra, ...r } } });
    const big = (shape: "capsule" | "wavy") => ({ ...DEFAULT_SPEC, shape, width: 100, height: 200, frame: "none" as const });
    // a dearer oval cut makes the capsule dearer; the organic rate does not touch it, and the other way round
    expect(mirrorEstimate(big("capsule"), at({ oval: 0.5 })).price).toBeGreaterThan(mirrorEstimate(big("capsule")).price);
    expect(mirrorEstimate(big("capsule"), at({ organic: 0.9 })).price).toBe(mirrorEstimate(big("capsule")).price);
    expect(mirrorEstimate(big("wavy"), at({ organic: 0.9 })).price).toBeGreaterThan(mirrorEstimate(big("wavy")).price);
    expect(mirrorEstimate(big("wavy"), at({ oval: 0.5 })).price).toBe(mirrorEstimate(big("wavy")).price);
  });
  it("never goes under the minimum", () => {
    expect(mirrorEstimate({ ...DEFAULT_SPEC, width: 30, height: 30, frame: "none" }).price).toBeGreaterThanOrEqual(roundPrice(DEFAULT_RATES.mirror.min));
  });
  it("prices neon by length and options", () => {
    const n = defaultPiece("neon");
    if (n.kind !== "neon") throw new Error();
    const wide = pieceEstimate({ ...n, width: 180 });
    expect(wide.price).toBeGreaterThan(pieceEstimate(n).price);
    expect(pieceEstimate({ ...n, color: "rgb" }).price).toBeGreaterThan(pieceEstimate(n).price);
  });
  it("prices every kind", () => {
    for (const k of ["neon", "art", "wood", "wallpaper"] as const) expect(pieceEstimate(defaultPiece(k)).price).toBeGreaterThan(0);
  });
});

describe("pieces in links", () => {
  it("round-trips every kind", () => {
    for (const k of ["neon", "art", "wood", "wallpaper"] as const) {
      const p = defaultPiece(k);
      const q = new URLSearchParams(pieceToQuery(p));
      expect(pieceFromQuery(k, q)).toEqual(p);
    }
  });
  it("clamps sizes and refuses outside images", () => {
    const p = pieceFromQuery("art", new URLSearchParams("w=9999&h=1&img=https://evil.example/x.png"));
    if (p.kind !== "art") throw new Error();
    expect(p.width).toBe(150);
    expect(p.height).toBe(30);
    expect(p.image).toBeUndefined();
    const s = pieceFromQuery("art", new URLSearchParams("img=session"));
    expect(s.kind === "art" && s.image).toBe("session");
  });
  it("keeps a neon's hex colour and brightness in its link", () => {
    const p = pieceFromQuery("neon", new URLSearchParams("color=12ABEF&glow=40"));
    expect(p).toMatchObject({ color: "#12abef", glow: 40 });
    expect(pieceFromQuery("neon", new URLSearchParams(pieceToQuery(p)))).toEqual(p);
    expect(pieceFromQuery("neon", new URLSearchParams("color=nope&glow=5"))).toMatchObject({ color: "pink", glow: 20 });
  });
  it("strips markup from neon text", () => {
    const p = pieceFromQuery("neon", new URLSearchParams("text=<script>hi"));
    expect(p.kind === "neon" && p.text).toBe("scripthi");
  });
});

describe("orders", () => {
  const s = DEFAULT_SETTINGS;
  it("re-prices catalogue lines from the catalogue, never from the browser", () => {
    const p = SEED_PRODUCTS[0];
    const r = priceLine(line({ slug: p.slug, variant: p.variants[1].id, unit: 1 }), SEED_PRODUCTS, s);
    expect(r?.unit).toBe(p.variants[1].price);
  });
  it("adds a finish's surcharge", () => {
    const p = SEED_PRODUCTS.find((x) => x.finishes?.some((f) => f.delta))!;
    const f = p.finishes!.find((x) => x.delta)!;
    expect(priceLine(line({ slug: p.slug, variant: p.variants[0].id, finish: f.id }), SEED_PRODUCTS, s)?.unit).toBe(p.variants[0].price + f.delta!);
  });
  it("drops unknown products", () => {
    expect(priceLine(line({ slug: "nope" }), SEED_PRODUCTS, s)).toBeNull();
  });
  it("re-prices studio lines from the rates", () => {
    const q = toQuery({ ...DEFAULT_SPEC, qty: 1 });
    const r = priceLine(line({ kind: "custom", config: { type: "mirror", query: q }, unit: 1 }), SEED_PRODUCTS, s);
    expect(r?.unit).toBe(mirrorEstimate(fromQuery(new URLSearchParams(q))).price);
    expect(r?.estimate).toBe(true);
    expect(r?.madeToOrder).toBe(true);
  });
  it("asks a deposit for made-to-measure and refuses cash on delivery for it", () => {
    const t = totals([line({ unit: 1000, madeToOrder: true })], "oujda", s);
    expect(t.deposit).toBe(300);
    expect(t.balance).toBe(700);
    expect(allowedPayments(s, true, "oujda")).not.toContain("cod");
    expect(allowedPayments(s, false, "oujda")).toContain("cod");
  });
  it("takes payment at the showroom for a delivery in Oujda only (CON-291)", () => {
    for (const custom of [true, false]) {
      expect(allowedPayments(s, custom, "oujda")).toContain("showroom");
      for (const z of s.zones.filter((x) => x.id !== "oujda")) expect(allowedPayments(s, custom, z.id), z.id).not.toContain("showroom");
    }
  });
  it("adds delivery and the glass surcharge outside the hanging zone", () => {
    const glass = [line({ unit: 1000, fragile: true })];
    expect(totals(glass, "oujda", s).delivery).toBe(0);
    expect(totals(glass, "maroc", s).delivery).toBe(150 + s.fragileExtra);
  });
  it("makes long references from the crypto generator, readable on a phone (CON-213)", () => {
    const refs = Array.from({ length: 200 }, () => orderRef());
    for (const r of refs) expect(r).toMatch(/^INT-[2-9A-HJ-NP-Z]{10}$/);
    expect(new Set(refs).size).toBe(200);
    // every byte lands on one of the 32 letters: 32 divides 256, so none is more likely
    expect(orderRef(() => Uint8Array.from([0, 31, 32, 255, 64, 1, 2, 3, 4, 5]))).toBe("INT-2Z2Z234567");
  });
  it("opens the page for new and for old references only", () => {
    expect(ORDER_REF.test(orderRef())).toBe(true);
    expect(ORDER_REF.test("INT-7K3QXA")).toBe(true);
    for (const bad of ["INT-7K3QX", "INT-7K3QXA4", "INT-7K3QXA4M9P2", "int-7k3qxa", "INT-7K3QXa", "INT-7K3QXA4M9P/x", "X-INT-7K3QXA"]) {
      expect(ORDER_REF.test(bad)).toBe(false);
    }
  });
});

describe("settings", () => {
  it("keeps defaults for missing or wrong fields", () => {
    const m = mergeDeep(DEFAULT_SETTINGS, { depositPct: 0.5, payments: { cod: false }, zones: "nope" });
    expect(m.depositPct).toBe(0.5);
    expect(m.payments.cod).toBe(false);
    expect(m.payments.card).toBe(true);
    expect(m.zones).toEqual(DEFAULT_SETTINGS.zones);
  });
});

describe("product form", () => {
  it("round-trips a catalogue product", () => {
    for (const p of SEED_PRODUCTS) {
      const r = parseProduct(toValues(p));
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.product.variants).toEqual(p.variants);
        expect(r.product.images.map((i) => i.src)).toEqual(p.images.map((i) => i.src));
      }
    }
  });
  it("reports missing fields", () => {
    const r = parseProduct({ ...toValues(SEED_PRODUCTS[0]), slug: "Bad Slug", name: "", variants: [], images: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors)).toEqual(expect.arrayContaining(["slug", "name", "variants", "images"]));
  });
});

describe("CMI (shop checkout)", () => {
  it("reads an approved shop payment and rejects a changed amount", () => {
    const cfg = { clientId: "600000000", storeKey: "key", gateway: "https://testpayment.cmi.co.ma/fim/est3Dgate" };
    const fields = { clientid: "600000000", amount: "300.00", oid: "INT-ABCDEF", ProcReturnCode: "00", Response: "Approved", TransId: "T1", rnd: "1" };
    const HASH = cmiHash(fields, "key");
    expect(readCmiCallback(cfg, { ...fields, HASH })).toEqual({ kind: "approved", oid: "INT-ABCDEF", amountC: 30000, transId: "T1" });
    expect(readCmiCallback(cfg, { ...fields, amount: "1.00", HASH }).kind).toBe("bad_signature");
  });
});
