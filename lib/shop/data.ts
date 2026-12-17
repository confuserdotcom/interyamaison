import "server-only";
import { unstable_cache } from "next/cache";
import { supabasePublic } from "@/lib/supabase/public";
import { type Product, SEED_PRODUCTS } from "./catalog";
import { supabaseService } from "@/lib/supabase/service";
import { withPlaceholder } from "./images";
import { cleanOff } from "./options";
import { type Promotion, normCode, rowToPromotion } from "./promotions";
import { DEFAULT_SETTINGS, type ShopSettings, mergeDeep } from "./settings";

export type Review = { author: string; city: string | null; rating: number; body: string; product: string | null; photo: string | null };

/** test reviews, shown until the team enters real ones (flagged on the page as examples) */
export const SEED_REVIEWS: Review[] = [
  { author: "Salma B.", city: "Oujda", rating: 5, body: "Miroir organique posé en une heure, exactement comme dans le configurateur. L’équipe a même réglé la hauteur avec nous.", product: "miroir-organique-laiton", photo: null },
  { author: "Youssef E.", city: "Berkane", rating: 5, body: "Néon pour mon café, livré en 5 jours. Le rendu est encore plus beau qu’en photo.", product: "neon-logo", photo: null },
  { author: "Imane K.", city: "Nador", rating: 4, body: "Tasseaux de chêne dans le salon, très bon conseil sur les dimensions. Livraison un jour plus tard que prévu.", product: "tasseaux-chene", photo: null },
];

const TIMEOUT = AbortSignal.timeout.bind(AbortSignal);

const productsFromDb = unstable_cache(
  async (): Promise<Product[] | null> => {
    const sb = supabasePublic();
    if (!sb) return null;
    const { data, error } = await sb.from("products").select("slug, category, featured, active, data").eq("active", true).order("position").abortSignal(TIMEOUT(4000));
    if (error) throw new Error(`products: ${error.message}`);
    if (!data?.length) return null;
    // pictures waiting for approval (ADR 0013) never reach the shop
    return data.map((r) => {
      const p = { ...(r.data as unknown as Product) };
      delete p.proposed;
      // a product saved without pictures still has one to show: the placeholder (images.ts)
      return { ...p, images: withPlaceholder(p.images), slug: r.slug, category: r.category as Product["category"], featured: r.featured, active: r.active };
    });
  },
  ["shop-products"],
  { tags: ["shop"], revalidate: 600 },
);

/**
 * The catalogue, and whether it could be read. `unreadable` means the database did not answer and
 * nothing was cached: the test catalogue stands in for browsing, but a real product missing from
 * it is not "no longer sold", so the cart and the checkout must not judge lines by it (CON-279).
 * A database that is not set up, or holds no product, is not unreadable: then the test catalogue is the shop.
 */
export async function getCatalogue(): Promise<{ products: Product[]; unreadable: boolean }> {
  try {
    return { products: (await productsFromDb()) ?? SEED_PRODUCTS, unreadable: false };
  } catch (e) {
    console.warn("[getCatalogue] catalogue unreadable, using test catalogue:", e instanceof Error ? e.message : e);
    return { products: SEED_PRODUCTS, unreadable: true };
  }
}

/** the live catalogue, or the built-in test catalogue when the database has none or does not answer */
export async function getProducts(): Promise<Product[]> {
  return (await getCatalogue()).products;
}

export async function getProduct(slug: string) {
  return (await getProducts()).find((p) => p.slug === slug) ?? null;
}

const settingsFromDb = unstable_cache(
  async (): Promise<ShopSettings> => {
    const sb = supabasePublic();
    if (!sb) return DEFAULT_SETTINGS;
    const { data, error } = await sb.from("shop_settings").select("data").eq("id", 1).abortSignal(TIMEOUT(4000)).maybeSingle();
    if (error) throw new Error(`shop_settings: ${error.message}`);
    const s = mergeDeep(DEFAULT_SETTINGS, data?.data ?? {});
    return { ...s, off: cleanOff(s.off) };
  },
  ["shop-settings"],
  { tags: ["shop"], revalidate: 600 },
);

export async function getShopSettings(): Promise<ShopSettings> {
  try {
    return await settingsFromDb();
  } catch (e) {
    console.warn("[getShopSettings] using defaults:", e instanceof Error ? e.message : e);
    return DEFAULT_SETTINGS;
  }
}

const PROMO_COLUMNS = "id, name, scope, categories, products, kind, value, starts_at, ends_at, code, active";
const promoRows = (rows: unknown[] | null) => (rows ?? []).map(rowToPromotion).filter((p): p is Promotion => !!p);

// Promotions without a code, as a visitor may see them (RLS: on, no code, not ended). Cached with
// the shop; priceFor still checks start and end against the clock, so a cached list never applies
// one outside its dates.
const publicPromotions = unstable_cache(
  async (): Promise<Promotion[]> => {
    const sb = supabasePublic();
    if (!sb) return [];
    const { data, error } = await sb.from("promotions").select(PROMO_COLUMNS).abortSignal(TIMEOUT(4000));
    if (error) throw new Error(`promotions: ${error.message}`);
    return promoRows(data);
  },
  ["shop-promotions"],
  { tags: ["shop"], revalidate: 300 },
);

/**
 * The promotions priceFor should know about (ADR 0006): the public ones, plus the one behind
 * `code` when the visitor typed one. A code is looked up on the server only, never listed to the
 * browser. Any failure, a missing table included, means "no promotions": list prices, never an error.
 */
export async function getPromotions(code?: string): Promise<Promotion[]> {
  const typed = normCode(code);
  const [open, coded] = await Promise.all([
    publicPromotions().catch((e) => {
      console.warn("[getPromotions] none:", e instanceof Error ? e.message : e);
      return [] as Promotion[];
    }),
    typed && /^[A-Z0-9]{3,24}$/.test(typed) && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
      ? supabaseService().from("promotions").select(PROMO_COLUMNS).eq("code", typed).eq("active", true).abortSignal(TIMEOUT(4000))
          .then(({ data, error }) => (error ? [] : promoRows(data)), () => [] as Promotion[])
      : Promise.resolve([] as Promotion[]),
  ]);
  return [...open, ...coded];
}

const reviewsFromDb = unstable_cache(
  async (): Promise<Review[] | null> => {
    const sb = supabasePublic();
    if (!sb) return null;
    const { data, error } = await sb.from("shop_reviews").select("author, city, rating, body, product_slug, photo").eq("published", true).order("created_at", { ascending: false }).limit(30).abortSignal(TIMEOUT(4000));
    if (error) throw new Error(`reviews: ${error.message}`);
    if (!data?.length) return null;
    return data.map((r) => ({ author: r.author, city: r.city, rating: r.rating, body: r.body, product: r.product_slug, photo: r.photo }));
  },
  ["shop-reviews"],
  { tags: ["shop"], revalidate: 600 },
);

/** real reviews, or the examples (sample: true) while there are none */
export async function getReviews(): Promise<{ reviews: Review[]; sample: boolean }> {
  try {
    const r = await reviewsFromDb();
    return r ? { reviews: r, sample: false } : { reviews: SEED_REVIEWS, sample: true };
  } catch {
    return { reviews: SEED_REVIEWS, sample: true };
  }
}
