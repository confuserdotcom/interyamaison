import { SITE_URL } from "./site";

/**
 * schema.org data that search engines read to show a page's place in the site
 * (breadcrumbs) and the pieces a catalogue page lists (CON-206). Paths include
 * the language prefix; SITE_URL is added here.
 */
export type Crumb = { name: string; path: string };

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

/** JSON for a <script type="application/ld+json">: "<" escaped so no text can close the tag */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
