import "server-only";
import { unstable_cache } from "next/cache";
import { supabasePublic } from "@/lib/supabase/public";
import { DEFAULT_HERO_FILM, type HeroFilmId, isHeroFilm } from "./heroFilm";

/** a slow database must never hold up the home page or a build */
const TIMEOUT_MS = 4000;

/** throws on failure, so a failure is never cached; only good answers are */
const fromDatabase = unstable_cache(
  async (): Promise<HeroFilmId> => {
    const sb = supabasePublic();
    if (!sb) return DEFAULT_HERO_FILM;
    const { data, error } = await sb.from("business_facts").select("hero_film").eq("id", 1).abortSignal(AbortSignal.timeout(TIMEOUT_MS)).maybeSingle();
    if (error) throw new Error(`hero_film: ${error.message}`);
    // null: the owner never picked. A film since taken off the site is not an error either.
    return isHeroFilm(data?.hero_film) ? data.hero_film : DEFAULT_HERO_FILM;
  },
  ["hero-film"],
  { tags: ["hero-film"], revalidate: 3600 },
);

/** the film the owner picked for the home page (CON-424); never throws, falls back to the default film */
export async function getHeroFilm(): Promise<HeroFilmId> {
  try {
    return await fromDatabase();
  } catch (e) {
    console.warn("[getHeroFilm] using the default film:", e instanceof Error ? e.message : e);
    return DEFAULT_HERO_FILM;
  }
}
