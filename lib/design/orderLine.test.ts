import { describe, expect, it } from "vitest";
import { fromAddress, toAddress, withInHand } from "./document";
import { MAX_DESIGN_CHARS, catalogueLine, designMatches, readDesign, studioQuery } from "./orderLine";
import { fromQuery } from "@/lib/mirror";
import { type Product, SEED_PRODUCTS } from "@/lib/shop/catalog";
import { type CartLine, priceLine } from "@/lib/shop/order";
import { priceFor, priced, studioQuery as productQuery } from "@/lib/shop/pricing";
import { DEFAULT_SETTINGS } from "@/lib/shop/settings";

const doc = (q: string) => fromAddress(new URLSearchParams(q));
const mirror = (q: string) => fromQuery(new URLSearchParams(q));
const WALL = "r=salon&c=cream&s=arch&w=80&h=160&f=oak&ww=420&wh=290&x=-60&more=type%3Dneon%26text%3Dsalam%26w%3D90%26x%3D80%26y%3D150";

describe("the design an order line carries (CON-20)", () => {
  it("is read back whole: room, placement and the other pieces", () => {
    const d = doc(WALL);
    expect(d.items).toHaveLength(2);
    expect(readDesign(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });

  it("is refused when it is not a design, or is too long", () => {
    for (const bad of [null, undefined, "x", 3, [], {}, { v: 2, items: [] }]) expect(readDesign(bad)).toBeNull();
    expect(readDesign({ ...doc(WALL), junk: "x".repeat(MAX_DESIGN_CHARS) })).toBeNull();
  });

  it("puts the ordered piece first, the others after it in their order", () => {
    const d = doc(WALL);
    const w = withInHand(d, d.items[1]);
    expect(w.items.map((i) => i.piece.kind)).toEqual(["neon", "mirror"]);
    expect(withInHand(d, d.items[0])).toEqual(d);
  });

  it("matches the address of its first piece only", () => {
    const d = doc(WALL);
    expect(designMatches(d, "mirror", "r=salon&s=arch&w=80&h=160&f=oak")).toBe(true);
    expect(designMatches(d, "mirror", "r=salon&s=arch&w=90&h=160&f=oak")).toBe(false);
    expect(designMatches(d, "neon", "type=neon&text=salam&w=90")).toBe(false);
    expect(designMatches(withInHand(d, d.items[1]), "neon", "type=neon&text=salam&w=90")).toBe(true);
    expect(designMatches(withInHand(d, d.items[1]), "neon", "type=neon&text=salam&w=200")).toBe(false);
  });

  it("matches a set of mirrors, which the line counts as its quantity", () => {
    expect(designMatches(doc("s=round&w=60&f=brass&q=3"), "mirror", "s=round&w=60&f=brass&q=1")).toBe(true);
  });
});

describe("studioQuery: what 'Open in 3D' opens", () => {
  it("the whole wall when the design is there", () => {
    const d = doc(WALL);
    expect(studioQuery({ config: { query: "s=arch" }, design: d })).toBe(toAddress(d));
  });
  it("the piece's address for an older order, a quote's design, or a design that does not hold", () => {
    expect(studioQuery({ config: { type: "mirror", query: "s=arch" } })).toBe("s=arch");
    expect(studioQuery({ v: 1, query: "s=round", spec: {} })).toBe("s=round");
    expect(studioQuery({ config: { query: "s=arch" }, design: { v: 9 } })).toBe("s=arch");
  });
  it("nothing for a line without a design", () => {
    for (const x of [null, undefined, {}, { slug: "a" }, "x"]) expect(studioQuery(x)).toBeNull();
  });
});

describe("a catalogue piece added from the studio keeps its options (CON-160)", () => {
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
    const opened = mirror(productQuery(capsule, "60x120")!);
    expect(opened.led).toBe("none");
    const studio = priceFor({ from: "studio", spec: { ...opened, led: "back" }, product: capsule });
    expect(studio.unit).toBe(2390 + 300);
    expect(studio.unit).toBe(priceFor({ from: "product", product: capsule, variant: "60x120", choices: { led: "back" } }).unit);

    const line = catalogueLine(capsule, studio, "fr");
    expect(line).toMatchObject({ kind: "product", slug: capsule.slug, variant: "60x120", choices: { led: "back" } });
    expect(line.detail).toContain("LED arrière");
    const cartLine: CartLine = { id: "x", ...line, qty: 1, unit: studio.unit, estimate: false, madeToOrder: true, fragile: true };
    expect(priceLine(cartLine, [priced(capsule)], DEFAULT_SETTINGS)?.unit).toBe(studio.unit);
  });

  it("writes the first value when the option was left as it opened", () => {
    const q = priceFor({ from: "studio", spec: mirror(productQuery(capsule, "50x90")!), product: capsule });
    expect(catalogueLine(capsule, q, "en")).toMatchObject({ variant: "50x90", choices: { led: "none" } });
  });

  it("has no choices on a product without options", () => {
    const q = priceFor({ from: "studio", spec: mirror(productQuery(base, "50x90")!), product: base });
    expect(catalogueLine(base, q, "en")).not.toHaveProperty("choices");
  });
});
