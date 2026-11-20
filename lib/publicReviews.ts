import "server-only";
import { unstable_cache } from "next/cache";
import { supabasePublic } from "@/lib/supabase/public";

export type OwnReview = { stars: number; text: string; lang: "fr" | "en" | "ar"; author: string; city: string | null; reply: string | null; at: string };
export type OwnReviews = { count: number; avg: number | null; items: OwnReview[] };

const NONE: OwnReviews = { count: 0, avg: null, items: [] };

/** throws on failure, so a failure is never cached */
const fromDatabase = unstable_cache(
  async (): Promise<OwnReviews> => {
    const sb = supabasePublic();
    if (!sb) return NONE;
    const { data, error } = await sb.rpc("public_reviews").abortSignal(AbortSignal.timeout(4000));
    if (error) throw new Error(`public_reviews: ${error.message}`);
    const r = data as { count?: number; avg?: number | string | null; items?: OwnReview[] } | null;
    return { count: Number(r?.count ?? 0), avg: r?.avg == null ? null : Number(r.avg), items: r?.items ?? [] };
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
