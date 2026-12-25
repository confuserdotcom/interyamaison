import { describe, expect, it } from "vitest";
import { SEED_ARTICLES } from "./journal";
import { legalDocIds } from "./legal";
import { pageIds } from "./pages";
import { roomSlugs } from "./roomPages";
import { AI_SEARCH_BOTS, alternatesFor, indexablePaths, robotsRules, roomSharePhoto, seoMeta, shouldIndex, sitemapEntries, sitemapProducts } from "./seo";
import { SEED_PRODUCTS } from "./shop/seed";
import { locales } from "./site";

describe("alternatesFor", () => {
  it("points the canonical at the page itself and lists every language plus x-default", () => {
    expect(alternatesFor("en", "/pieces/salon")).toEqual({
      canonical: "/en/pieces/salon",
      languages: { fr: "/fr/pieces/salon", en: "/en/pieces/salon", "x-default": "/fr/pieces/salon" },
    });
  });

  it("handles the home page without a trailing slash", () => {
    expect(alternatesFor("fr", "").canonical).toBe("/fr");
  });
});

describe("seoMeta", () => {
  it("shares the same title, description and url it is given", () => {
    const m = seoMeta({ lang: "en", path: "/faq", title: "FAQ — Interya", description: "Answers" });
    expect(m.openGraph).toMatchObject({ title: "FAQ — Interya", description: "Answers", url: "/en/faq", locale: "en_GB" });
    expect(m.twitter).toMatchObject({ card: "summary_large_image", title: "FAQ — Interya" });
    expect(m.robots).toBeUndefined();
  });

  it("uses the alt text in the page's language for the share picture", () => {
    const fr = seoMeta({ lang: "fr", path: "", title: "t", description: "d" });
    const images = (fr.openGraph as { images: { alt: string; url: string }[] }).images;
    expect(images[0].url).toMatch(/^\/photos\/.+\.jpg$/);
    expect(images[0].alt).toMatch(/showroom/i);
  });

  it("keeps a draft out of search results but lets crawlers follow its links", () => {
    expect(seoMeta({ lang: "fr", path: "/x", title: "t", description: "d", noindex: true }).robots).toEqual({ index: false, follow: true });
  });
});

describe("roomSharePhoto", () => {
  it("gives every room page its own picture", () => {
    for (const s of roomSlugs) expect(roomSharePhoto(s).src).toMatch(/^\/(photos|catalog\/pieces)\//);
  });
});

describe("indexablePaths", () => {
  const paths = indexablePaths(SEED_ARTICLES, SEED_PRODUCTS);

  it("lists the home, configurator, every room and every content page once", () => {
    expect(paths).toContain("");
    expect(paths).toContain("/configurateur");
    for (const s of roomSlugs) expect(paths).toContain(`/pieces/${s}`);
    for (const p of pageIds) expect(paths).toContain(`/${p}`);
    for (const d of legalDocIds) expect(paths).toContain(`/legal/${d}`);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("leaves out unreviewed articles and the maintenance page", () => {
    for (const a of SEED_ARTICLES.filter((x) => !x.reviewed)) expect(paths).not.toContain(`/journal/${a.slug}`);
    expect(paths.some((p) => p.includes("maintenance"))).toBe(false);
  });

  it("lists the live catalogue, not the test one: a piece sold only in the database is in, one switched off is out (CON-284)", () => {
    const live = indexablePaths(SEED_ARTICLES, [{ slug: "miroir-reel", active: true }, { slug: "neon-retire", active: false }]);
    expect(live).toContain("/produit/miroir-reel");
    expect(live).not.toContain("/produit/neon-retire");
    for (const p of SEED_PRODUCTS) expect(live).not.toContain(`/produit/${p.slug}`);
  });
});

describe("sitemapProducts (CON-284)", () => {
  const real = [{ slug: "miroir-reel", active: true }];

  it("lists the catalogue it was given when it could be read", () => {
    expect(sitemapProducts({ products: real, unreadable: false }, false)).toBe(real);
  });

  it("refuses when the catalogue cannot be read, so the last good sitemap stays served", () => {
    expect(() => sitemapProducts({ products: SEED_PRODUCTS, unreadable: true }, false)).toThrow(/cannot be read/);
  });

  it("lets a build go on with the stand-in, since it has no earlier sitemap to keep", () => {
    expect(sitemapProducts({ products: SEED_PRODUCTS, unreadable: true }, true)).toBe(SEED_PRODUCTS);
  });
});

describe("sitemapEntries", () => {
  const entries = sitemapEntries(SEED_ARTICLES, SEED_PRODUCTS, "https://example.ma");

  it("has one absolute url per page and language, each with its translations", () => {
    expect(entries).toHaveLength(indexablePaths(SEED_ARTICLES, SEED_PRODUCTS).length * locales.length);
    for (const e of entries) {
      expect(e.url).toMatch(/^https:\/\/example\.ma\/(fr|en)(\/|$)/);
      expect(Object.keys(e.alternates.languages).sort()).toEqual([...locales].sort());
      expect(Object.values(e.alternates.languages)).toContain(e.url);
    }
  });
});

describe("robots", () => {
  it("blocks everything until the real domain is set", () => {
    expect(shouldIndex({})).toBe(false);
    expect(robotsRules({}).rules).toEqual([{ userAgent: "*", disallow: "/" }]);
  });

  it("blocks preview builds and the maintenance period even with a domain", () => {
    expect(shouldIndex({ NEXT_PUBLIC_SITE_URL: "https://interya.ma", VERCEL_ENV: "preview" })).toBe(false);
    expect(shouldIndex({ NEXT_PUBLIC_SITE_URL: "https://interya.ma", MAINTENANCE_MODE: "1" })).toBe(false);
  });

  it("opens the real domain and points at its sitemap", () => {
    const r = robotsRules({ NEXT_PUBLIC_SITE_URL: "https://interya.ma", VERCEL_ENV: "production" }, "https://interya.ma");
    expect(r).toMatchObject({ sitemap: "https://interya.ma/sitemap.xml" });
    expect(r.rules[0]).toMatchObject({ userAgent: "*", allow: "/" });
  });

  it("names the AI search crawlers, with the same private paths as everyone (CON-445)", () => {
    const { rules } = robotsRules({ NEXT_PUBLIC_SITE_URL: "https://interya.ma", VERCEL_ENV: "production" }, "https://interya.ma");
    expect(AI_SEARCH_BOTS).toContain("OAI-SearchBot");
    const [everyone, named] = rules as { userAgent: string | string[]; allow: string; disallow: string[] }[];
    expect(named).toMatchObject({ userAgent: AI_SEARCH_BOTS, allow: "/" });
    // a named group replaces the "*" one for that crawler: a path missing here would be open to it
    expect(named.disallow).toEqual(everyone.disallow);
  });

  it("keeps the admin out of search engines on the real domain", () => {
    const r = robotsRules({ NEXT_PUBLIC_SITE_URL: "https://interya.ma", VERCEL_ENV: "production" }, "https://interya.ma");
    expect([r.rules[0].disallow].flat()).toContain("/admin");
  });
});
