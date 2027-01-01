// A catalogue piece changed in the studio costs its catalogue price plus what the changes add (CON-278, the
// owner's rule). Every product, every finish, every change: before this, a neon changed into another sign
// altogether was sold at the plain product's price.
import { describe, expect, it } from "vitest";
import { type MirrorSpec, fromQuery, toQuery } from "@/lib/mirror";
import { fromAddress } from "@/lib/design/document";
import { onQuote } from "./catalog";
import { SEED_PRODUCTS } from "./seed";
import { type CartLine } from "./order";
import { priceLine } from "./priceLine";
import { type PieceSpec, pieceFromQuery, pieceToQuery } from "./pieces";
import { pieceEstimate, priceFor, priced, studioQuery, variantSize } from "./pricing";
import { DEFAULT_SETTINGS } from "./settings";

// a piece on quote has no price to change (CON-457)
const sized = SEED_PRODUCTS.filter((p) => !onQuote(p) && p.config && p.config.type !== "wallpaper" && p.variants.some((v) => variantSize(v.id)));
const read = (type: string, q: URLSearchParams): MirrorSpec | PieceSpec => (type === "mirror" ? { ...fromQuery(q), qty: 1 } : pieceFromQuery(type as PieceSpec["kind"], q));
/** each product as its page opens it, at each size and finish it is sold in */
const asSold = sized.flatMap((p) => p.variants.filter((v) => variantSize(v.id)).flatMap((v) => [undefined, ...(p.finishes ?? []).map((f) => f.id)].map((f) => ({ p, v, f, q: new URLSearchParams(studioQuery(p, v.id, f)!) }))));
const quote = (p: (typeof sized)[number], q: URLSearchParams) => priceFor({ from: "studio", spec: read(p.config!.type, q), product: p });
const changed = (q: URLSearchParams, to: Record<string, string>) => { const z = new URLSearchParams(q); for (const [k, v] of Object.entries(to)) z.set(k, v); return z; };

/** what a client can add to each kind of piece, by its link parameters */
const ADDS: Record<string, Record<string, string>[]> = {
  neon: [{ text: "Barbershop\nOujda 24h" }, { backing: "black" }, { backing: "cut" }, { out: "1" }, { icon: "star" }, { text: "Bonne\nnuit", c2: "white" }, { text: "Barbershop\nOujda 24h", backing: "black", out: "1", icon: "star" }],
  mirror: [{ l: "back" }, { l: "front" }, { b: "1" }, { fog: "1" }, { l: "back", fog: "1", b: "1" }],
  art: [{ frame: "oak" }, { img: "/uploads/mine.png" }],
  wood: [{ led: "1" }, { wood: "walnut" }],
};

describe("a catalogue piece in the studio", () => {
  it("costs exactly its catalogue price while it is what the product sells", () => {
    expect(asSold.length).toBeGreaterThan(30);
    for (const { p, v, f, q } of asSold) {
      const page = priceFor({ from: "product", product: p, variant: v.id, finish: f });
      const studio = quote(p, q);
      // opened without a finish, the studio names the one its preset shows; the page's price for that one
      const same = f ? page : priceFor({ from: "product", product: p, variant: v.id, finish: studio.finish });
      expect([studio.unit, studio.estimate, studio.changed], `${p.slug} ${v.id} ${f}`).toEqual([same.unit, false, undefined]);
    }
  });

  it("stays at that price wherever it hangs, whatever the room, the brightness or the invisible spaces", () => {
    for (const { p, v, f, q } of asSold) {
      const moved = quote(p, changed(q, { r: "bath", c: "sage", x: "40", ...(p.config!.type === "neon" ? { glow: "50", text: `${q.get("text") ?? "salam"}  \n` } : {}) }));
      expect([moved.unit, moved.changed], `${p.slug} ${v.id} ${f}`).toEqual([quote(p, q).unit, undefined]);
    }
  });

  it("never gets cheaper by being changed, and says it was changed", () => {
    for (const { p, v, f, q } of asSold) for (const add of ADDS[p.config!.type]) {
      const before = quote(p, q), after = quote(p, changed(q, add));
      expect(after.unit, `${p.slug} ${v.id} ${f} ${JSON.stringify(add)}`).toBeGreaterThanOrEqual(before.unit);
      if (JSON.stringify(read(p.config!.type, changed(q, add))) !== JSON.stringify(read(p.config!.type, q)) && after.finish === before.finish && JSON.stringify(after.choices) === JSON.stringify(before.choices)) expect(after.changed, `${p.slug} ${f} ${JSON.stringify(add)}`).toBe(true);
    }
  });

  it("never gets cheaper by a centimetre more, nor loses much by a centimetre less", () => {
    for (const { p, q } of asSold.filter((x) => !x.f && x.p.config!.type !== "art")) for (const key of p.config!.type === "neon" ? ["w"] : ["w", "h"]) {
      let last: { n: number; unit: number } | null = null;
      for (let n = 30; n <= 200; n++) {
        const z = changed(q, { [key]: String(n) });
        const spec = read(p.config!.type, z) as { width: number; height?: number };
        // the studio rounds and limits sizes: look at what it really makes
        const real = key === "w" ? spec.width : spec.height!;
        if (last && real <= last.n) continue;
        const unit = quote(p, z).unit;
        if (last) {
          expect(unit, `${p.slug} ${q} ${key} ${last.n} -> ${real}`).toBeGreaterThanOrEqual(last.unit);
          expect(unit - last.unit, `jump: ${p.slug} ${q} ${key} ${last.n} -> ${real}, ${last.unit} -> ${unit}`).toBeLessThanOrEqual(Math.max(120, last.unit * 0.12) * (real - last.n));
        }
        last = { n: real, unit };
      }
    }
  });

  it("a painting at a size not sold keeps the full estimate, and is never under a size sold that fits inside it", () => {
    let seen = 0;
    for (const { p, v, q } of asSold.filter((x) => !x.f && x.p.config!.type === "art")) {
      const [w, h] = variantSize(v.id)!;
      for (const more of [1, 5, 10, 30]) {
        const z = changed(q, { w: String(w + more), h: String(h! + more) });
        const spec = read("art", z) as PieceSpec & { width: number; height: number };
        if (p.variants.some((x) => x.id === `${spec.width}x${spec.height}`) || spec.width < w || spec.height < h!) continue;
        const got = quote(p, z);
        expect(got.unit, `${p.slug} ${spec.width}x${spec.height}`).toBeGreaterThanOrEqual(Math.max(v.price, pieceEstimate(spec).price));
        expect([got.estimate, got.changed]).toEqual([true, true]);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(15);
  });

  it("costs the catalogue price plus the difference the changes make to the estimate", () => {
    const salam = sized.find((p) => p.slug === "neon-salam")!, q = new URLSearchParams(studioQuery(salam, "90", "pink")!);
    const sign = changed(q, { text: "Barbershop\nOujda 24h", backing: "black", out: "1", icon: "star" });
    const adds = pieceEstimate(read("neon", sign) as PieceSpec).raw - pieceEstimate(read("neon", q) as PieceSpec).raw;
    const got = quote(salam, sign);
    expect(got.unit).toBe(1790 + Math.round(adds / 10) * 10);
    expect(got.unit).toBeGreaterThan(5000);
    // the range is about what was added; the catalogue part is certain
    expect(got.low).toBeGreaterThan(1790);
    expect(got.high - got.unit).toBeLessThan(got.unit * 0.1);
  });
});

describe("the order of a changed catalogue piece", () => {
  const list = SEED_PRODUCTS.map(priced);
  const salam = sized.find((p) => p.slug === "neon-salam")!;
  const sign = changed(new URLSearchParams(studioQuery(salam, "90", "pink")!), { text: "Barbershop\nOujda 24h", backing: "black", out: "1" });
  const spec = read("neon", sign) as PieceSpec;
  const line = (more: Partial<CartLine>): CartLine => ({ id: "1", kind: "custom", config: { type: "neon", query: pieceToQuery(spec) }, title: "t", detail: "d", qty: 1, unit: 1, estimate: true, madeToOrder: true, fragile: false, ...more });

  it("is priced by the server as the studio showed it, whatever the browser says", () => {
    const got = priceLine(line({ slug: "neon-salam", unit: 5 }), list, DEFAULT_SETTINGS)!;
    expect(got).toMatchObject({ unit: quote(salam, sign).unit, estimate: true, madeToOrder: true, slug: "neon-salam" });
  });

  it("is refused when the product it started from is gone, or is another kind of piece", () => {
    expect(priceLine(line({ slug: "neon-gone" }), list, DEFAULT_SETTINGS)).toBeNull();
    expect(priceLine(line({ slug: "miroir-rond-led" }), list, DEFAULT_SETTINGS)).toBeNull();
  });

  it("cannot pass as the plain product: a product line never carries a changed design", () => {
    const doc = fromAddress(sign) as unknown as { doc?: unknown };
    const design = JSON.parse(JSON.stringify(doc.doc ?? doc));
    const got = priceLine(line({ kind: "product", slug: "neon-salam", variant: "90", finish: "pink", config: undefined, design }), list, DEFAULT_SETTINGS)!;
    expect(got.unit).toBe(1790);
    expect(got.design).toBeUndefined();
  });

  it("costs the same when it is priced again: the cart, then the checkout, then the order", () => {
    for (const { p, q } of asSold.filter((x) => !x.f)) for (const add of [{}, ...ADDS[p.config!.type]]) {
      const x = read(p.config!.type, changed(q, add));
      const query = "kind" in x ? pieceToQuery(x) : toQuery(x);
      const once = priceLine(line({ slug: p.slug, config: { type: p.config!.type, query } }), list, DEFAULT_SETTINGS)!;
      const twice = priceLine(once, list, DEFAULT_SETTINGS)!;
      expect([twice.unit, twice.estimate, twice.slug], `${p.slug} ${JSON.stringify(add)}`).toEqual([once.unit, once.estimate, p.slug]);
      expect(once.unit, `${p.slug} ${JSON.stringify(add)}`).toBe(quote(p, new URLSearchParams(query)).unit);
    }
  });

  it("a mirror from nothing is priced as before", () => {
    const m = fromQuery(new URLSearchParams("s=arch&w=77&h=133&l=back"));
    expect(priceLine(line({ config: { type: "mirror", query: toQuery({ ...m, qty: 1 }) } }), list, DEFAULT_SETTINGS)!.unit).toBe(priceFor({ from: "studio", spec: { ...m, qty: 1 } }).unit);
  });
});
