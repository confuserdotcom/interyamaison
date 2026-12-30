import type { Metadata } from "next";
import type { Article } from "./journal";
import { legalDocIds } from "./legal";
import { pageIds } from "./pages";
import { type Photo, PHOTOS, roomPhotos } from "./photos";
import { type RoomSlug, roomSlugs } from "./roomPages";
import { type Locale, SITE_URL, locales } from "./site";
import { SHOWN_CATEGORIES, type Product } from "./shop/catalog";

/**
 * Search and sharing data for every page: the canonical address, the other
 * language versions, the picture shown when a link is shared, and the list
 * that goes into sitemap.xml. Paths here never include the language prefix.
 */

/** the language people land on when no version matches theirs */
export const DEFAULT_LOCALE: Locale = "fr";

const OG_LOCALE: Record<Locale, string> = { fr: "fr_MA", en: "en_GB" };

/** "/fr" + "" is the home page; every other path starts with "/" */
export const localePath = (lang: Locale, path: string) => `/${lang}${path}`;

export function alternatesFor(lang: Locale, path: string): NonNullable<Metadata["alternates"]> {
  return {
    canonical: localePath(lang, path),
    languages: {
      ...Object.fromEntries(locales.map((l) => [l, localePath(l, path)])),
      "x-default": localePath(DEFAULT_LOCALE, path),
    },
  };
}

/** the picture used when a page is shared; the showroom unless the page has its own */
export const DEFAULT_SHARE_PHOTO: Photo = PHOTOS.showroom;
export const roomSharePhoto = (slug: RoomSlug): Photo => roomPhotos[slug][0] ?? DEFAULT_SHARE_PHOTO;

type SeoInput = {
  lang: Locale;
  path: string;
  title: string;
  description: string;
  photo?: Photo;
  /** keep the page out of search results but still follow its links */
  noindex?: boolean;
  type?: "website" | "article";
};

export function seoMeta({ lang, path, title, description, photo = DEFAULT_SHARE_PHOTO, noindex, type = "website" }: SeoInput): Metadata {
  const image = { url: photo.src, width: photo.w, height: photo.h, alt: photo.alt[lang] };
  return {
    title,
    description,
    alternates: alternatesFor(lang, path),
    openGraph: {
      type,
      siteName: "Interya",
      title,
      description,
      url: localePath(lang, path),
      locale: OG_LOCALE[lang],
      alternateLocale: locales.filter((l) => l !== lang).map((l) => OG_LOCALE[l]),
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

type Listed = Pick<Article, "slug" | "reviewed" | "date">;
type Sold = Pick<Product, "slug" | "active">;

/**
 * Every page search engines should know about; drafts, products switched off and the
 * maintenance page stay out. `products` is the live catalogue (getCatalogue), so a piece
 * sold only in the database is listed and a test piece no longer sold is not (CON-284).
 */
export function indexablePaths(articles: Listed[], products: Sold[]): string[] {
  return [
    "",
    "/catalogue",
    ...SHOWN_CATEGORIES.map((c) => `/catalogue/${c.id}`),
    ...products.filter((p) => p.active !== false).map((p) => `/produit/${p.slug}`),
    "/creer",
    "/photo",
    "/conseil",
    "/configurateur",
    "/pieces",
    ...roomSlugs.map((s) => `/pieces/${s}`),
    ...pageIds.map((p) => `/${p}`),
    ...legalDocIds.map((d) => `/legal/${d}`),
    ...(articles.some((a) => a.reviewed) ? ["/journal"] : []),
    ...articles.filter((a) => a.reviewed).map((a) => `/journal/${a.slug}`),
  ];
}

/**
 * Search engines may crawl only the real domain. The temporary vercel.app
 * address stays out so it never competes with the real one later, and so do
 * preview builds and the maintenance period.
 */
export function shouldIndex(env: Record<string, string | undefined>): boolean {
  return Boolean(env.NEXT_PUBLIC_SITE_URL) && env.VERCEL_ENV !== "preview" && env.MAINTENANCE_MODE !== "1";
}

/**
 * The crawlers that AI answers are built from, let in by name (CON-445). "*" already lets them in;
 * the names say it is meant, and keep them in if the rule for "*" ever gets stricter.
 * OAI-SearchBot decides whether a page can appear in ChatGPT search. Training crawlers (GPTBot,
 * ClaudeBot, Google-Extended) are a separate choice and stay under "*".
 */
export const AI_SEARCH_BOTS = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Perplexity-User", "Claude-SearchBot", "Claude-User"];

/** a crawler with a group of its own ignores the "*" group, so both groups carry this same list */
const PRIVATE = ["/fr/maintenance", "/en/maintenance", "/admin"];

export function robotsRules(env: Record<string, string | undefined>, base: string = SITE_URL) {
  return shouldIndex(env)
    ? {
        rules: [
          { userAgent: "*", allow: "/", disallow: PRIVATE },
          { userAgent: AI_SEARCH_BOTS, allow: "/", disallow: PRIVATE },
        ],
        sitemap: `${base}/sitemap.xml`,
        host: base,
      }
    : { rules: [{ userAgent: "*", disallow: "/" }] };
}

export type SitemapEntry = {
  url: string;
  lastModified?: string;
  alternates: { languages: Record<string, string> };
};

/**
 * The products the sitemap lists. When the catalogue could not be read, the test catalogue standing
 * in for it would drop every real product from the sitemap, and search engines would take them as
 * gone: refuse instead, so the last good sitemap stays served (a failed revalidation keeps it).
 * Only a build has no earlier sitemap to keep; it lists the stand-in, replaced at the next
 * revalidation, rather than failing the whole deploy.
 */
export function sitemapProducts(c: { products: Sold[]; unreadable: boolean }, building: boolean): Sold[] {
  if (c.unreadable && !building) throw new Error("sitemap: the catalogue cannot be read; keeping the last sitemap");
  return c.products;
}

export function sitemapEntries(articles: Listed[], products: Sold[], base: string = SITE_URL): SitemapEntry[] {
  const dated = new Map(articles.map((a) => [`/journal/${a.slug}`, a.date]));
  return indexablePaths(articles, products).flatMap((path) =>
    locales.map((lang) => ({
      url: `${base}${localePath(lang, path)}`,
      ...(dated.has(path) ? { lastModified: dated.get(path) } : {}),
      alternates: { languages: Object.fromEntries(locales.map((l) => [l, `${base}${localePath(l, path)}`])) },
    })),
  );
}
