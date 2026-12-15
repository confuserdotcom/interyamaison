import { type T, fr, frT } from "@/lib/admin/i18n/core";
import { type JournalStatus, journalStatuses, parseBody } from "@/lib/journal";
import { type RoomSlug, roomSlugs } from "@/lib/roomPages";

/** the article form as the team fills it, all text */
export type ArticleValues = {
  slug: string; status: JournalStatus; published_on: string; room: string;
  title_fr: string; title_en: string; description_fr: string; description_en: string; body_fr: string; body_en: string;
};

export type ArticleRow = Omit<ArticleValues, "room"> & { room: RoomSlug | null };

export const STATUS_LABEL: Record<JournalStatus, string> = {
  hidden: fr("Caché"),
  draft: fr("Sur le site, pas encore relu"),
  reviewed: fr("Relu, visible sur Google"),
};

const TEXT = ["slug", "published_on", "room", "title_fr", "title_en", "description_fr", "description_en", "body_fr", "body_en"] as const;

export function formToArticle(f: FormData): ArticleValues {
  const v = Object.fromEntries(TEXT.map((k) => [k, String(f.get(k) ?? "").trim()])) as Omit<ArticleValues, "status">;
  const s = String(f.get("status") ?? "");
  return { ...v, slug: v.slug.toLowerCase(), status: (journalStatuses as readonly string[]).includes(s) ? (s as JournalStatus) : "hidden" };
}

const realDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

/** checks the form; the same limits as the database, said in words */
export function parseArticle(v: ArticleValues, t: T = frT): { ok: true; row: ArticleRow } | { ok: false; errors: Record<string, string> } {
  const e: Record<string, string> = {};
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.slug) || v.slug.length < 2 || v.slug.length > 80)
    e.slug = t("Lettres minuscules sans accent, chiffres et tirets (2 à 80), ex. miroir-entree-etroite.");
  if (!realDate(v.published_on)) e.published_on = t("Date invalide.");
  if (v.room && !(roomSlugs as readonly string[]).includes(v.room)) e.room = t("Pièce inconnue.");
  const live = v.status !== "hidden";
  const need = (k: keyof ArticleValues, max: number, required: boolean) => {
    const n = v[k].length;
    if (required && !n) e[k] = live && k.endsWith("_en") ? t("À remplir avant de mettre l'article sur le site.") : t("À remplir.");
    else if (n > max) e[k] = t("{max} caractères au plus ({n}).", { max, n });
  };
  need("title_fr", 140, true); need("description_fr", 300, true); need("body_fr", 40000, true);
  need("title_en", 140, live); need("description_en", 300, live); need("body_en", 40000, live);
  for (const k of ["body_fr", "body_en"] as const)
    if (!e[k] && v[k] && !parseBody(v[k]).some((s) => s.p.length)) e[k] = t("Il faut au moins un paragraphe, pas seulement des titres.");
  if (Object.keys(e).length) return { ok: false, errors: e };
  return { ok: true, row: { ...v, room: (v.room || null) as RoomSlug | null } };
}
