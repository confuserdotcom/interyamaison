import "server-only";
import { unstable_cache } from "next/cache";
import { supabasePublic } from "@/lib/supabase/public";
import type { GalleryItem } from "./words";

/** throws on failure, so a failure is never cached */
const fromDatabase = unstable_cache(
  async (): Promise<GalleryItem[]> => {
    const sb = supabasePublic();
    if (!sb) return [];
    const { data, error } = await sb.rpc("public_gallery").abortSignal(AbortSignal.timeout(4000));
    if (error) throw new Error(`public_gallery: ${error.message}`);
    return (Array.isArray(data) ? data : []) as GalleryItem[];
  },
  ["public-gallery"],
  { tags: ["gallery"], revalidate: 3600 },
);

/** the photos clients agreed to show, newest first; never throws */
export async function getGallery(): Promise<GalleryItem[]> {
  try {
    return await fromDatabase();
  } catch (e) {
    console.warn("[getGallery] none shown:", e instanceof Error ? e.message : e);
    return [];
  }
}
