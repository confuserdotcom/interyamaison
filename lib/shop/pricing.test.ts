import { describe, expect, it } from "vitest";
import { fromQuery } from "@/lib/mirror";
import { SEED_PRODUCTS } from "./seed";
import { pieceFromQuery } from "./pieces";
import { DEFAULT_RATES, matchVariant, mirrorEstimate, pieceEstimate, priceFor, studioQuery, variantSize } from "./pricing";
import type { Product } from "./catalog";
import type { PieceKind } from "./pieces";

const bySlug = (s: string) => SEED_PRODUCTS.find((p) => p.slug === s)!;
// prices of its own, so these rules are checked apart from the owner’s list
const sable: Product = { ...bySlug("miroir-organique-laiton"), variants: bySlug("miroir-organique-laiton").variants.map((v) => (v.id === "80x120" ? { ...v, price: 2790 } : v)), finishes: bySlug("miroir-organique-laiton").finishes!.map((f) => (f.id === "black" ? { ...f, delta: 150 } : f)) };
const lune = bySlug("miroir-rond-led");
const salam = bySlug("neon-salam");
const arches = bySlug("papier-peint-arches");
const mirror = (q: string) => fromQuery(new URLSearchParams(q));

describe("priceFor (one price for product page, studio and cart)", () => {
  it("a made-to-measure mirror ordered several times costs its unit price times the quantity, as the order charges it", () => {
    for (const q of ["s=rect&w=50&h=70&f=none&q=2", "s=organic&w=95&h=135&f=brass&q=3", "s=round&w=80&h=80&l=back&q=4"]) {
      const spec = fromQuery(new URLSearchParams(q));
      const quote = priceFor({ from: "studio", spec });
      expect(quote.estimate).toBe(true);
      expect(quote.total).toBe(quote.unit * quote.qty);
      expect(quote.low).toBeLessThanOrEqual(quote.total);
      expect(quote.high).toBeGreaterThanOrEqual(quote.total);
    }
  });

  it("reads variant sizes", () => {
    expect(variantSize("60x90")).toEqual([60, 90]);
    expect(variantSize("80")).toEqual([80, null]);
    expect(variantSize("roll")).toBeNull();
  });

  it("prices a catalogue piece as variant plus finish", () => {
    const q = priceFor({ from: "product", product: sable, variant: "80x120", finish: "black", qty: 2 });
    expect(q).toMatchObject({ unit: 2790 + 150, total: (2790 + 150) * 2, estimate: false, variant: "80x120", finish: "black" });
  });

  it("falls back to the first variant for an unknown id", () => {
    expect(priceFor({ from: "product", product: sable, variant: "nope" }).unit).toBe(sable.variants[0].price);
  });

  it("keeps the catalogue price in the studio while the size is a catalogue size", () => {
    const spec = mirror(`${sable.config!.query}`);
    const studio = priceFor({ from: "studio", spec, product: sable });
    const page = priceFor({ from: "product", product: sable, variant: "80x120", finish: "brass" });
    expect(studio).toMatchObject({ unit: page.unit, estimate: false, variant: "80x120", finish: "brass" });
  });

  it("adds the finish delta the studio picked", () => {
    const spec = mirror("s=organic&w=80&h=120&f=black");
    expect(priceFor({ from: "studio", spec, product: sable }).unit).toBe(2790 + 150);
  });

  it("reads a single number as a round mirror", () => {
    const spec = mirror(lune.config!.query);
    expect(matchVariant(lune, spec)?.id).toBe("80");
    expect(priceFor({ from: "studio", spec, product: lune }).unit).toBe(lune.variants.find((v) => v.id === "80")!.price);
  });

  it("is worked out from the m² once the size leaves the product's sizes", () => {
    const spec = mirror("s=organic&w=85&h=120&f=brass");
    const q = priceFor({ from: "studio", spec, product: bySlug("miroir-organique-laiton") });
    // 1.02 m² at 500 DH: one exact figure, not a range (owner, 2026-12-30, CON-167)
    expect(q).toMatchObject({ unit: 510, low: 510, high: 510 });
  });

  it("matches a neon by width and its colour as finish, rgb with its delta", () => {
    const spec = pieceFromQuery("neon", new URLSearchParams("text=salam&color=rgb&w=90"));
    expect(priceFor({ from: "studio", spec, product: salam })).toMatchObject({ unit: 1790 + 250, variant: "90", finish: "rgb" });
  });

  it("adds the two-colour surcharge to a sign with a second colour on its next line (CON-264)", () => {
    const one = pieceFromQuery("neon", new URLSearchParams("text=Bonne%0Anuit&color=pink&w=100"));
    const two = pieceFromQuery("neon", new URLSearchParams("text=Bonne%0Anuit&color=pink&c2=white&w=100"));
    expect(pieceEstimate(two).price).toBeGreaterThan(pieceEstimate(one).price);
    expect(pieceEstimate(two).price / pieceEstimate(one).price).toBeCloseTo(1 + DEFAULT_RATES.neon.twoColorPct, 1);
    // no second line, the same colour twice, or the colour-changing tube: one colour, no surcharge
    for (const q of ["text=salam&color=pink&c2=white&w=100", "text=Bonne%0Anuit&color=pink&c2=pink&w=100", "text=Bonne%0Anuit&color=rgb&c2=white&w=100"]) {
      const p = pieceFromQuery("neon", new URLSearchParams(q));
      const plain = pieceFromQuery("neon", new URLSearchParams(q.replace(/&c2=\w+/, "")));
      expect(pieceEstimate(p).price).toBe(pieceEstimate(plain).price);
    }
  });

  it("never sells a two-colour sign at a one-colour catalogue price: it is made to measure", () => {
    const spec = pieceFromQuery("neon", new URLSearchParams("text=salam%0Ahabibi&color=pink&c2=white&w=90"));
    const q = priceFor({ from: "studio", spec, product: salam });
    expect(q).toMatchObject({ estimate: true, changed: true, variant: "90" });
    expect(q.unit).toBeGreaterThan(1790);
  });

  it("prices any tube or colour on a neon product like a plain tube, and keeps it as the finish", () => {
    for (const color of ["amber", "#12abef", "12abef"]) {
      const spec = pieceFromQuery("neon", new URLSearchParams(`text=salam&color=${color}&w=90`));
      const q = priceFor({ from: "studio", spec, product: salam });
      expect(q).toMatchObject({ unit: 1790, variant: "90", estimate: false });
      expect(q.finish).toBe(color === "amber" ? "amber" : "#12abef");
    }
    expect(priceFor({ from: "product", product: salam, variant: "90", finish: "#12abef" })).toMatchObject({ unit: 1790, finish: "#12abef" });
    expect(priceFor({ from: "product", product: salam, variant: "90", finish: "rgb" }).unit).toBe(1790 + 250);
  });

  it("ignores a colour that is not one, and colours on products that are not neon", () => {
    expect(priceFor({ from: "product", product: salam, variant: "90", finish: "javascript:1" }).finish).toBeUndefined();
    expect(priceFor({ from: "product", product: sable, variant: sable.variants[0].id, finish: "#12abef" }).finish).toBeUndefined();
  });

  it("opens the studio with a picked hex colour, without its #", () => {
    expect(studioQuery(salam, "90", "#12abef")).toContain("color=12abef");
  });

  it("never matches a wallpaper area to a roll", () => {
    const spec = pieceFromQuery("wallpaper", new URLSearchParams(arches.config!.query));
    expect(priceFor({ from: "studio", spec, product: arches }).estimate).toBe(true);
  });

  it("prices a custom piece without a product from the rates", () => {
    const spec = pieceFromQuery("neon", new URLSearchParams("text=hello&w=120"));
    const q = priceFor({ from: "studio", spec });
    expect(q).toMatchObject({ unit: pieceEstimate(spec).price, estimate: true });
  });

  it("multiplies a mirror set by its quantity", () => {
    const spec = mirror("s=round&w=50&h=50&q=3");
    const q = priceFor({ from: "studio", spec });
    expect(q.qty).toBe(spec.qty);
    expect(q.unit).toBe(mirrorEstimate({ ...spec, qty: 1 }).price);
  });

  it("gives the same price on the product page and in the studio it opens, for every size and finish", () => {
    for (const p of SEED_PRODUCTS.filter((x) => x.config && x.config.type !== "wallpaper")) {
      for (const v of p.variants) {
        for (const f of p.finishes ?? [undefined]) {
          const link = new URLSearchParams(studioQuery(p, v.id, f?.id)!);
          const type = link.get("type") as PieceKind | null;
          const spec = type ? pieceFromQuery(type, link) : fromQuery(link);
          const page = priceFor({ from: "product", product: p, variant: v.id, finish: f?.id });
          const studio = priceFor({ from: "studio", spec, product: p });
          expect([p.slug, v.id, f?.id, studio.unit, studio.estimate]).toEqual([p.slug, v.id, f?.id, page.unit, false]);
        }
      }
    }
  });
});

describe("a frame with its own outline (CON-71)", () => {
  const roundInSquare = "s=round&w=90&h=90&f=oak&fo=square";
  const plainRound = "s=round&w=70&h=70&f=oak";

  it("adds the panel at its rate, with the outline's surcharge", () => {
    const e = mirrorEstimate(fromQuery(new URLSearchParams(roundInSquare)), DEFAULT_RATES);
    const panel = e.lines.find((l) => l.label === "panel")!;
    // 0.81 m² panel minus a 70 cm round glass ≈ 0.425 m², oak 850 DH/m², square 0 %
    expect(panel.amount).toBeGreaterThan(330);
    expect(panel.amount).toBeLessThan(390);
  });

  it("costs more than the same glass with a frame that hugs it", () => {
    const a = mirrorEstimate(fromQuery(new URLSearchParams(roundInSquare)), DEFAULT_RATES);
    const b = mirrorEstimate(fromQuery(new URLSearchParams(plainRound)), DEFAULT_RATES);
    expect(a.low).toBeGreaterThan(b.low);
  });

  it("follows the rates the owner sets", () => {
    const rates = structuredClone(DEFAULT_RATES);
    rates.mirror.panelM2.oak = 0;
    const e = mirrorEstimate(fromQuery(new URLSearchParams(roundInSquare)), rates);
    expect(e.lines.find((l) => l.label === "panel")).toBeUndefined();
  });
});

describe("frame extras (CON-84)", () => {
  const at = (link: string) => mirrorEstimate(fromQuery(new URLSearchParams(link)), DEFAULT_RATES);
  const line = (link: string, label: string) => at(link).lines.find((l) => l.label === label)?.amount;
  const base = "s=round&w=90&h=90&f=oak&fo=square";

  it("an open frame trades its panel for spacers at their price each", () => {
    expect(line(`${base}&ff=open`, "panel")).toBeUndefined();
    // a 70 cm round glass is held by 8 spacers of 40 DH
    expect(line(`${base}&ff=open`, "spacers")).toBe(8 * DEFAULT_RATES.mirror.spacer);
    expect(line(base, "spacers")).toBeUndefined();
  });

  it("raised glass adds its share of the glass price", () => {
    expect(line(`${base}&gr=1`, "raised")).toBe(Math.round(line(base, "glass")! * DEFAULT_RATES.mirror.raisedPct));
  });

  it("a double line adds its share of the frame-edge price, and nothing while the strip comes with the mirror", () => {
    expect(line(`${base}&fd=1`, "double")).toBeUndefined();
    const paid = structuredClone(DEFAULT_RATES);
    paid.mirror.stripM.oak = 200;
    const at200 = (link: string, label: string) => mirrorEstimate(fromQuery(new URLSearchParams(link)), paid).lines.find((l) => l.label === label)?.amount;
    expect(at200(`${base}&fd=1`, "double")).toBeCloseTo(at200(base, "frame")! * DEFAULT_RATES.mirror.doubleLinePct, -1);
    expect(line("s=round&w=70&h=70&f=none&fd=1", "double")).toBeUndefined();
  });

  it("follows the price editor", () => {
    const r = { ...DEFAULT_RATES, mirror: { ...DEFAULT_RATES.mirror, spacer: 55 } };
    const e = mirrorEstimate(fromQuery(new URLSearchParams(`${base}&ff=open`)), r);
    expect(e.lines.find((l) => l.label === "spacers")?.amount).toBe(8 * 55);
  });
});

describe("a picture's frame build (CON-457)", () => {
  const price = (q: string) => priceFor({ from: "studio", spec: pieceFromQuery("art" as PieceKind, new URLSearchParams(`art=boat&w=80&h=60&frame=oak&${q}`)) }).unit;
  it("a wide or floating frame and a mat cost more, the crop costs nothing", () => {
    expect(price("edge=float")).toBeGreaterThan(price(""));
    expect(price("edge=wide")).toBeGreaterThan(price("edge=float"));
    expect(price("mat=1")).toBeGreaterThan(price(""));
    expect(price("crop=160.10.90")).toBe(price(""));
  });
});
