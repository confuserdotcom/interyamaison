import "server-only";
import { unstable_cache } from "next/cache";
import { supabasePublic } from "@/lib/supabase/public";
import { type Article, SEED_ARTICLES, parseBody } from "./journal";
import type { RoomSlug } from "./roomPages";

const fromDatabase = unstable_cache(
  async (): Promise<Article[] | null> => {
    const sb = supabasePublic();
    if (!sb) return null;
    const { data, error } = await sb.from("journal_articles")
      .select("slug, status, published_on, room, title_fr, title_en, description_fr, description_en, body_fr, body_en")
      .neq("status", "hidden").order("published_on", { ascending: false }).order("created_at", { ascending: false })
      .abortSignal(AbortSignal.timeout(4000));
    if (error) throw new Error(`journal_articles: ${error.message}`);
    return (data ?? []).map((r) => ({
      slug: r.slug,
      reviewed: r.status === "reviewed",
      date: r.published_on,
      room: (r.room ?? undefined) as RoomSlug | undefined,
      title: { fr: r.title_fr, en: r.title_en },
      description: { fr: r.description_fr, en: r.description_en },
      body: { fr: parseBody(r.body_fr), en: parseBody(r.body_en) },
    }));
  },
  ["journal-articles"],
  { tags: ["journal"], revalidate: 3600 },
);

/** the articles on the site, newest first; the built-in ones if the database can't be reached */
export async function getArticles(): Promise<Article[]> {
  try {
    return (await fromDatabase()) ?? SEED_ARTICLES;
  } catch (e) {
    console.warn("[getArticles] using the built-in articles:", e instanceof Error ? e.message : e);
    return SEED_ARTICLES;
  }
}

export async function getArticle(slug: string) {
  return (await getArticles()).find((a) => a.slug === slug) ?? null;
}
