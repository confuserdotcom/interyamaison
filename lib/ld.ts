import { type Priced, priceFor } from "./shop/pricing";
import type { Deal } from "./shop/promotions";
import { openingConfiguration } from "./shop/rules";
import { type Locale, SITE_URL, locales } from "./site";

/**
 * schema.org data that search engines read to show a page's place in the site
 * (breadcrumbs) and the pieces a catalogue page lists (CON-206). Paths include
 * the language prefix; SITE_URL is added here.
 */
export type Crumb = { name: string; path: string };

/** one id for the shop, so the site, the products and the articles all point at the same business (CON-445) */
export const BUSINESS_ID = `${SITE_URL}/#business`;

/** the site itself: gives search results the name to show next to its pages */
export function websiteLd(name: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name,
    url: `${SITE_URL}/`,
    inLanguage: [...locales],
    publisher: { "@id": BUSINESS_ID },
  };
}

export function breadcrumbLd(crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${SITE_URL}${c.path}` })),
  };
}

export function itemListLd(name: string, items: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, url: `${SITE_URL}${c.path}` })),
  };
}

/**
 * One schema.org Offer per size, at the price the buy box shows for it: priceFor with the
 * finish the page opens on and the promotion running at `deal.now` (CON-284). Google compares
 * this price with the page, so it must never be the list price while a promotion lowers it.
 * When a promotion with an end applies, priceValidUntil says the day it stops.
 */
export function productOffers(p: Priced, url: string, lang: Locale, deal?: Deal) {
  const { finish } = openingConfiguration(p);
  return p.variants.map((v) => {
    const q = priceFor({ from: "product", product: p, variant: v.id, finish }, undefined, deal);
    const ends = q.promotion && deal?.promotions.find((x) => x.id === q.promotion!.id)?.endsAt;
    return {
      "@type": "Offer", name: v.label[lang], price: q.unit, priceCurrency: "MAD",
      ...(ends ? { priceValidUntil: new Date(ends).toISOString().slice(0, 10) } : {}),
      // a piece made after the order is not "in stock"
      availability: `https://schema.org/${p.madeToOrder ? "MadeToOrder" : "InStock"}`,
      itemCondition: "https://schema.org/NewCondition", seller: { "@id": BUSINESS_ID }, url: `${SITE_URL}${url}`,
    };
  });
}

/** JSON for a <script type="application/ld+json">: "<" escaped so no text can close the tag */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
