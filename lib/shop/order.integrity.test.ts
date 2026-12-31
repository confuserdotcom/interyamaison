// What the server stores must be what the server priced (CON-99).
//
// These were known bugs, pinned with `it.fails` until CON-99 fixed them.

import { describe, expect, it } from "vitest";
import { type Product, finishOf, onQuote } from "./catalog";
import { SEED_PRODUCTS } from "./seed";
import { LUNE, WITH_LUNE } from "./testLune";
<<<<<<< origin/main
import { type CartLine, catalogueLine, liveLines, priceLine, totals } from "./order";
||||||| 8b8a5799
import { type CartLine, catalogueLine, liveLines, priceLine, totals } from "./order";
=======
import { type CartLine, catalogueLine, totals } from "./order";
import { liveLines, priceLine } from "./priceLine";
>>>>>>> HEAD
import { fromAddress } from "@/lib/design/document";
import { fromQuery } from "@/lib/mirror";
import { priceFor, priced, studioQuery } from "./pricing";
import { DEFAULT_SETTINGS } from "./settings";

const PRODUCTS = WITH_LUNE.map(priced);
const mirror = SEED_PRODUCTS.find((p) => p.category === "miroirs" && p.variants.length > 1 && p.finishes?.length)
  ?? SEED_PRODUCTS.find((p) => p.category === "miroirs" && p.variants.length > 1)!;
const small = mirror.variants[0];
const big = mirror.variants.at(-1)!;

const line = (over: Partial<CartLine> = {}): CartLine => ({
  id: "a", kind: "product", slug: mirror.slug, variant: small.id, title: mirror.name, detail: small.label.fr,
  qty: 1, unit: 1, estimate: false, madeToOrder: false, fragile: false, ...over,
});

describe("checkout stores only what it priced", () => {
  it("prices a known line from the catalogue, not from the browser's unit", () => {
    expect(big.price).toBeGreaterThan(small.price);
    expect(priceLine(line(), PRODUCTS, DEFAULT_SETTINGS)?.unit).toBe(small.price);
  });

  it("CON-99: a product line's detail is written by the server, not copied from the browser", () => {
    const out = priceLine(line({ detail: big.label.fr }), PRODUCTS, DEFAULT_SETTINGS)!;
    expect(out.detail).not.toBe(big.label.fr);
  });

  it("CON-99: an unknown variant is refused, not priced as the first one", () => {
    expect(priceLine(line({ variant: "999x999" }), PRODUCTS, DEFAULT_SETTINGS)).toBeNull();
  });

  it("CON-99: an unknown finish is refused, not priced without its extra", () => {
    expect(priceLine(line({ finish: "not-a-finish" }), PRODUCTS, DEFAULT_SETTINGS)).toBeNull();
  });

  it("CON-106: the cart keeps a line no longer sold, in its place, marked; the others are priced as usual", () => {
    const lines = [line({ id: "old", slug: "no-longer-sold" }), line({ id: "ok" }), line({ id: "size", variant: "999x999" })];
    const live = liveLines(lines, PRODUCTS, DEFAULT_SETTINGS);
    expect(live.map((l) => [l.id, !!l.gone])).toEqual([["old", true], ["ok", false], ["size", true]]);
    expect(live[1]).toEqual(priceLine(lines[1], PRODUCTS, DEFAULT_SETTINGS));
  });

  it("CON-99: an unknown delivery zone is refused, not charged as Oujda", () => {
    const l = priceLine(line(), PRODUCTS, DEFAULT_SETTINGS)!;
    expect(() => totals([l], "not-a-zone", DEFAULT_SETTINGS)).toThrow();
  });

  it("CON-99: the server writes the title and detail in the client's language, from what it priced", () => {
    const f = mirror.finishes?.at(-1);
    const out = priceLine(line({ variant: big.id, finish: f?.id, title: "x", detail: "y" }), PRODUCTS, DEFAULT_SETTINGS, undefined, "en")!;
    expect(out.title).toBe(`${mirror.name} — ${mirror.kind.en}`);
    expect(out.detail).toBe([big.label.en, f?.label.en].filter(Boolean).join(", "));
    expect(out.unit).toBe(big.price + (f?.delta ?? 0));
  });

  it("CON-99: a known finish and a line with no finish are both still priced", () => {
    expect(priceLine(line({ finish: undefined }), PRODUCTS, DEFAULT_SETTINGS)?.unit).toBe(small.price);
    const f = mirror.finishes?.[0];
    if (f) expect(priceLine(line({ finish: f.id }), PRODUCTS, DEFAULT_SETTINGS)?.unit).toBe(small.price + (f.delta ?? 0));
  });

  it("CON-99: a neon colour picked from the spectrum is still a known finish", () => {
    const neon = SEED_PRODUCTS.find((p) => p.config?.type === "neon" && p.variants.length);
    if (!neon) return;
    const colour = "#ff3366";
    const out = priceLine({ ...line(), slug: neon.slug, variant: neon.variants[0].id, finish: colour }, PRODUCTS, DEFAULT_SETTINGS);
    expect(!!out).toBe(!!finishOf(neon, colour));
  });
});

// Every catalogue piece, size and finish costs what it cost before CON-99: the fix changes
// which lines are accepted, never a price.
describe("CON-99 changes no price", () => {
  it("prices every seed product, size and finish as priceFor does", async () => {
    const { priceFor } = await import("./pricing");
    let n = 0;
    for (const p of SEED_PRODUCTS.filter((x) => !onQuote(x))) {
      for (const v of p.variants) {
        for (const f of [undefined, ...(p.finishes ?? [])]) {
          const want = priceFor({ from: "product", product: priced(p), variant: v.id, finish: f?.id }, DEFAULT_SETTINGS.rates);
          const got = priceLine({ ...line(), slug: p.slug, variant: v.id, finish: f?.id }, PRODUCTS, DEFAULT_SETTINGS);
          expect(got?.unit, `${p.slug} ${v.id} ${f?.id}`).toBe(want.unit);
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(50);
  });
  it("refuses a piece on quote, whatever price the browser sends (CON-457)", () => {
    const quoted = SEED_PRODUCTS.filter(onQuote);
    expect(quoted.length).toBeGreaterThan(0);
    for (const p of quoted) for (const v of p.variants)
      expect(priceLine({ ...line(), slug: p.slug, variant: v.id, finish: undefined, unit: 100 }, PRODUCTS, DEFAULT_SETTINGS), p.slug).toBeNull();
  });
});

describe("the design on an order line never changes its price (CON-20)", () => {
  const at = (q: string) => fromAddress(new URLSearchParams(q));
  const query = "type=neon&text=salam&w=90";
  const neon = (over: Partial<CartLine> = {}) => line({ kind: "custom", slug: undefined, variant: undefined, config: { type: "neon", query }, ...over });
  const alone = priceLine(neon(), PRODUCTS, DEFAULT_SETTINGS)!;

  it("keeps the design of the piece it priced", () => {
    const design = at(`${query}&r=salon&x=40&y=170`);
    const out = priceLine(neon({ design }), PRODUCTS, DEFAULT_SETTINGS)!;
    expect(out.design).toEqual(design);
    expect({ ...out, design: undefined }).toEqual({ ...alone, design: undefined });
  });

  it("drops a design of another piece, or one that is not a design, and still takes the order", () => {
    for (const design of [at("type=neon&text=salam&w=200"), at("s=arch"), { v: 1 }, "x"]) {
      const out = priceLine(neon({ design: design as never }), PRODUCTS, DEFAULT_SETTINGS)!;
      expect(out.design).toBeUndefined();
      expect(out.unit).toBe(alone.unit);
    }
  });

  it("keeps a catalogue piece's design only when it is that product in that size", () => {
    let kept = 0;
    for (const p of SEED_PRODUCTS.filter((x) => x.config)) {
      const design = at(p.config!.query);
      for (const v of p.variants) {
        const l = line({ slug: p.slug, variant: v.id, finish: p.finishes?.[0]?.id });
        const out = priceLine({ ...l, design }, PRODUCTS, DEFAULT_SETTINGS);
        expect(out?.unit).toBe(priceLine(l, PRODUCTS, DEFAULT_SETTINGS)?.unit);
        if (out?.design) kept++;
      }
      const other = at(p.config!.type === "neon" ? "s=arch" : query);
      expect(priceLine(line({ slug: p.slug, variant: p.variants[0].id, finish: p.finishes?.[0]?.id, design: other }), PRODUCTS, DEFAULT_SETTINGS)?.design).toBeUndefined();
    }
    // some products open in the studio exactly as they are sold: theirs stays, on one size only
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThanOrEqual(SEED_PRODUCTS.filter((x) => x.config).length);
  });

  it("CON-160: keeps a catalogue piece's design only when it shows the options ordered", () => {
    // Lune Ø 80 cm, warm LED: the studio drew it without anti-fog, the line orders it with
    const lune = LUNE;
    const drawn = (fog: boolean) => at(`${lune.config!.query}&k=warm${fog ? "&fog=1" : ""}`);
    const order = (antifog: string, design: ReturnType<typeof at>) =>
      priceLine(line({ slug: lune.slug, variant: "80", finish: "warm", choices: { antifog }, design }), PRODUCTS, DEFAULT_SETTINGS)!;
    expect(order("yes", drawn(true)).design).toEqual(drawn(true));
    expect(order("no", drawn(false)).design).toEqual(drawn(false));
    // the atelier must never see a piece other than the one paid for; the price stays the line's
    expect(order("yes", drawn(false)).design).toBeUndefined();
    expect(order("no", drawn(true)).design).toBeUndefined();
    expect(order("yes", drawn(false)).unit).toBe(lune.variants.find((v) => v.id === "80")!.price + 450);
  });

  it("CON-160: an option the studio cannot draw does not drop the design", () => {
    // a fixing choice with no studio parameter: the drawing says nothing about it, so it stays
    const lune = LUNE;
    const withFixing: Product = {
      ...lune,
      options: [...lune.options!, { id: "fixing", label: { fr: "Fixation", en: "Fixing" }, values: [{ id: "hidden", label: { fr: "Invisible", en: "Hidden" } }, { id: "cleat", label: { fr: "Tasseau", en: "Cleat" } }] }],
    };
    const design = at(`${lune.config!.query}&k=warm`);
    const out = priceLine(line({ slug: lune.slug, variant: "80", finish: "warm", choices: { antifog: "no", fixing: "cleat" }, design }), [priced(withFixing)], DEFAULT_SETTINGS)!;
    expect(out.design).toEqual(design);
  });
});

describe("a catalogue piece added from the studio keeps its options (CON-160)", () => {
  const spec = (q: string) => fromQuery(new URLSearchParams(q));
  // Capsule with its LED as an option group tied to the studio's `l` parameter: test data for this check only
  const base = SEED_PRODUCTS.find((p) => p.slug === "miroir-capsule-led")!;
  const capsule: Product = {
    ...base,
    options: [{
      id: "led", label: { fr: "Éclairage", en: "Lighting" }, studio: "l",
      values: [{ id: "none", label: { fr: "Sans LED", en: "No LED" } }, { id: "back", label: { fr: "LED arrière", en: "Back LED" }, delta: 300 }],
    }],
  };

  it("is priced the same in the studio, on the product page and at checkout", () => {
    // opened from the product page at a catalogue size with the first value, then the LED switched on in the studio
    const opened = spec(studioQuery(capsule, "60x120")!);
    expect(opened.led).toBe("none");
    const studio = priceFor({ from: "studio", spec: { ...opened, led: "back" }, product: capsule });
    expect(studio.unit).toBe(capsule.variants.find((v) => v.id === "60x120")!.price + 300);
    expect(studio.unit).toBe(priceFor({ from: "product", product: capsule, variant: "60x120", choices: { led: "back" } }).unit);

    const l = catalogueLine(capsule, studio, "fr");
    expect(l).toMatchObject({ kind: "product", slug: capsule.slug, variant: "60x120", choices: { led: "back" } });
    expect(l.detail).toContain("LED arrière");
    const cartLine: CartLine = { id: "x", ...l, qty: 1, unit: studio.unit, estimate: false, madeToOrder: true, fragile: true };
    expect(priceLine(cartLine, [priced(capsule)], DEFAULT_SETTINGS)?.unit).toBe(studio.unit);
  });

  it("writes the first value when the option was left as it opened", () => {
    const q = priceFor({ from: "studio", spec: spec(studioQuery(capsule, "50x90")!), product: capsule });
    expect(catalogueLine(capsule, q, "en")).toMatchObject({ variant: "50x90", choices: { led: "none" } });
  });

  it("has no choices on a product without options", () => {
    const plain: Product = { ...base, options: undefined };
    const q = priceFor({ from: "studio", spec: spec(studioQuery(plain, "50x90")!), product: plain });
    expect(catalogueLine(plain, q, "en")).not.toHaveProperty("choices");
  });

  it("keeps a neon colour off the preset list as the line's finish", () => {
    const neon = SEED_PRODUCTS.find((p) => p.config?.type === "neon" && p.finishes?.length)!;
    const l = catalogueLine(neon, { variant: neon.variants[0].id, finish: "#ff3366" }, "en");
    expect(l.finish).toBe(finishOf(neon, "#ff3366")?.id);
    expect(l.finish).toBeTruthy();
  });
});
