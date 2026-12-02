"use server";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { type ArticleValues, formToArticle, parseArticle } from "@/lib/admin/journalForm";
import { requireCan } from "@/lib/auth/session";
import { journalStatuses } from "@/lib/journal";
import { locales } from "@/lib/site";
import { supabaseServer } from "@/lib/supabase/server";

export type ArticleState = { seq: number; values?: ArticleValues; errors?: Record<string, string>; error?: string; ok?: string };

/**
 * The site's journal pages and sitemap read the "journal" tag. The article's own address is
 * named too: a visit while it was hidden left a "not found" page that the tag doesn't reach.
 */
function refresh(slug: string) {
  updateTag("journal");
  for (const lang of locales) revalidatePath(`/${lang}/journal/${slug}`);
  revalidatePath("/admin/journal");
}

export async function saveArticle(prev: ArticleState, form: FormData): Promise<ArticleState> {
  await requireCan("catalogue.write");
  const seq = prev.seq + 1;
  const values = formToArticle(form);
  const id = String(form.get("id") ?? "");
  const version = Number(form.get("version") ?? 0);
  const r = parseArticle(values);
  if (!r.ok) return { seq, values, errors: r.errors, error: "Corrigez les champs signalés." };
  const sb = await supabaseServer();
  const { slug, ...rest } = r.row;
  const q = id
    // the address never changes once made: links to it may already be shared
    ? sb.from("journal_articles").update(rest).eq("id", id).eq("version", version).select("id").maybeSingle()
    : sb.from("journal_articles").insert(r.row).select("id").maybeSingle();
  const { data, error } = await q;
  if (error) return { seq, values, error: error.code === "23505" ? "Cette adresse existe déjà : choisissez-en une autre." : `Enregistrement impossible : ${error.message}` };
  if (!data) return { seq, values, error: "Modifié entre-temps par quelqu'un d'autre. Rechargez la page." };
  refresh(slug);
  if (!id) redirect(`/admin/journal/${slug}?ok=1`);
  return { seq, values, ok: values.status === "hidden" ? "Enregistré. L'article reste caché." : "Enregistré. L'article est à jour sur le site." };
}

/** the quick switch on the list: hidden, on the site, or read and in Google */
export async function setArticleStatus(form: FormData) {
  await requireCan("catalogue.write");
  const status = String(form.get("status"));
  if (!(journalStatuses as readonly string[]).includes(status)) return;
  const sb = await supabaseServer();
  // the database refuses to show an article with no English; the list then says why
  const { error } = await sb.from("journal_articles").update({ status }).eq("id", String(form.get("id")));
  refresh(String(form.get("slug")));
  if (error) redirect(`/admin/journal?err=${encodeURIComponent(String(form.get("slug")))}`);
}
