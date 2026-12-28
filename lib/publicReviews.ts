import "server-only";
import { publicRead } from "@/lib/publicRead";
import { unstable_cache } from "next/cache";
import { supabasePublic } from "@/lib/supabase/public";

/** photo: the public copy of the client's photo, shown only once approved (ADR 0035) */
export type OwnReview = {
  stars: number; text: string; lang: "fr" | "en" | "ar"; author: string; city: string | null; reply: string | null; at: string;
  photo?: { path: string; w: number; h: number } | null;
};
export type OwnReviews = { count: number; avg: number | null; items: OwnReview[] };

const NONE: OwnReviews = { count: 0, avg: null, items: [] };

const shape = (data: unknown): OwnReviews => {
  const r = data as { count?: number; avg?: number | string | null; items?: OwnReview[] } | null;
  return { count: Number(r?.count ?? 0), avg: r?.avg == null ? null : Number(r.avg), items: r?.items ?? [] };
};

/** throws on failure, so a failure is never cached */
const fromDatabase = unstable_cache(
  async (): Promise<OwnReviews> => {
    const sb = supabasePublic();
    if (!sb) return NONE;
    const { data, error } = await publicRead((signal) => sb.rpc("public_reviews").abortSignal(signal));
    if (error) throw new Error(`public_reviews: ${error.message}`);
    return shape(data);
  },
  ["public-reviews"],
  { tags: ["reviews"], revalidate: 3600 },
);

/** the reviews clients left after delivery, approved by the atelier; never throws */
export async function getOwnReviews(): Promise<OwnReviews> {
  try {
    return await fromDatabase();
  } catch (e) {
    console.warn("[getOwnReviews] none shown:", e instanceof Error ? e.message : e);
    return NONE;
  }
}

const ofProduct = unstable_cache(
  async (slug: string): Promise<OwnReviews> => {
    const sb = supabasePublic();
    if (!sb) return NONE;
    const { data, error } = await publicRead((signal) => sb.rpc("product_reviews", { p_slug: slug }).abortSignal(signal));
    if (error) throw new Error(`product_reviews: ${error.message}`);
    return shape(data);
  },
  ["product-reviews"],
  { tags: ["reviews"], revalidate: 3600 },
);

/** the approved reviews of orders holding this product, and their count and average; never throws */
export async function getProductReviews(slug: string): Promise<OwnReviews> {
  try {
    return await ofProduct(slug);
  } catch (e) {
    console.warn("[getProductReviews] none shown:", e instanceof Error ? e.message : e);
    return NONE;
  }
}
