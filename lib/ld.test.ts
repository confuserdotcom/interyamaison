import { describe, expect, it } from "vitest";
import { BUSINESS_ID, breadcrumbLd, itemListLd, ldJson, productOffers, websiteLd } from "./ld";
import { SEED_PRODUCTS } from "./shop/seed";
import { priced, priceFor } from "./shop/pricing";
import type { Promotion } from "./shop/promotions";
import { openingConfiguration } from "./shop/rules";
import { SITE_URL } from "./site";

describe("productOffers (CON-284)", () => {
  const p = priced(SEED_PRODUCTS.find((x) => x.variants.length > 1 && x.finishes?.length) ?? SEED_PRODUCTS[0]);
  const { finish } = openingConfiguration(p);
  const shown = (variant: string, deal?: Parameters<typeof priceFor>[2]) => priceFor({ from: "product", product: p, variant, finish }, undefined, deal).unit;
  const promo = (over: Partial<Promotion>): Promotion => ({
    id: "p1", name: "Soldes", scope: "all", categories: [], products: [], kind: "percent", value: 20,
    startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2026-12-31T00:00:00.000Z", code: null, active: true, ...over,
  });
  const now = new Date("2026-12-17T12:00:00.000Z");

  it("gives each size the price the buy box shows, with its absolute address", () => {
    const offers = productOffers(p, "/fr/produit/x", "fr");
    expect(offers).toHaveLength(p.variants.length);
    p.variants.forEach((v, i) => {
      expect(offers[i]).toMatchObject({ "@type": "Offer", name: v.label.fr, price: shown(v.id), priceCurrency: "MAD", url: `${SITE_URL}/fr/produit/x` });
      expect(offers[i]).not.toHaveProperty("priceValidUntil");
    });
  });

  it("carries the running promotion's price and the day it ends", () => {
    const deal = { promotions: [promo({})], now };
    const offers = productOffers(p, "/fr/produit/x", "fr", deal);
    p.variants.forEach((v, i) => {
      expect(offers[i].price).toBe(shown(v.id, deal));
      expect(offers[i].price).toBeLessThan(shown(v.id));
      expect(offers[i].priceValidUntil).toBe("2026-12-31");
    });
  });

  it("leaves out priceValidUntil for a promotion with no end, and ignores code-only and finished promotions", () => {
    expect(productOffers(p, "/x", "en", { promotions: [promo({ endsAt: null })], now })[0]).not.toHaveProperty("priceValidUntil");
    const none = productOffers(p, "/x", "en", { promotions: [promo({ code: "VIP" }), promo({ id: "p2", endsAt: "2026-12-10T00:00:00.000Z" })], now });
    expect(none[0].price).toBe(shown(p.variants[0].id));
  });
});

describe("structured data (CON-206)", () => {
  it("numbers breadcrumbs from 1 with absolute addresses", () => {
    const ld = breadcrumbLd([{ name: "Interya", path: "/fr" }, { name: "Miroirs", path: "/fr/catalogue/miroirs" }]);
    expect(ld["@type"]).toBe("BreadcrumbList");
    expect(ld.itemListElement[1]).toEqual({ "@type": "ListItem", position: 2, name: "Miroirs", item: `${SITE_URL}/fr/catalogue/miroirs` });
  });
  it("ties the site and every offer to the one business (CON-445)", () => {
    expect(BUSINESS_ID).toBe(`${SITE_URL}/#business`);
    expect(websiteLd("Interya")).toMatchObject({ "@type": "WebSite", name: "Interya", url: `${SITE_URL}/`, publisher: { "@id": BUSINESS_ID } });
    const p = priced(SEED_PRODUCTS[0]);
    for (const o of productOffers(p, "/x", "fr")) expect(o.seller).toEqual({ "@id": BUSINESS_ID });
  });
  it("says a piece made after the order is made to order, not in stock (CON-445)", () => {
    const p = priced(SEED_PRODUCTS[0]);
    expect(productOffers({ ...p, madeToOrder: true }, "/x", "fr")[0].availability).toBe("https://schema.org/MadeToOrder");
    expect(productOffers({ ...p, madeToOrder: false }, "/x", "fr")[0].availability).toBe("https://schema.org/InStock");
  });
  it("lists items with their count", () => {
    const ld = itemListLd("Miroirs", [{ name: "A", path: "/fr/produit/a" }]);
    expect(ld.numberOfItems).toBe(1);
    expect(ld.itemListElement[0].url).toBe(`${SITE_URL}/fr/produit/a`);
  });
  it("never lets a name close the script tag", () => {
    expect(ldJson({ name: "</script><script>x" })).not.toContain("<");
  });
});
