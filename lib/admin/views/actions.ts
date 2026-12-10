"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { VIEW_PAGES, isViewPage } from "./pages";
import { parseView } from "./query";
import { ViewName } from "./saved";

/**
 * Saved views (ADR 0007, CON-90). Row-level security decides who may write what (only the owner
 * renames, shares or deletes; shared rows are read by everyone who may open the page); these
 * actions check the input and say what went wrong in the staff member's language.
 */

export type SavedResult = { ok: true; id: string } | { ok: false; error: string };
type Lang = "fr" | "en";

const ERR = {
  fr: { name: "Donnez un nom de 1 à 60 caractères.", page: "Cette page ne peut pas avoir de vues.", gone: "Cette vue n'existe plus.", failed: "La vue n'a pas pu être enregistrée. Réessayez." },
  en: { name: "Give it a name of 1 to 60 characters.", page: "This page cannot have views.", gone: "This view no longer exists.", failed: "The view could not be saved. Try again." },
} as const;

const Id = z.string().uuid();
const err = (lang: Lang) => ERR[lang === "en" ? "en" : "fr"];
// the sidebar lists saved views on every admin page
const refresh = () => revalidatePath("/admin", "layout");

/** saves the list's current address under a name; `qs` is the address as the page wrote it */
export async function saveView(input: { page: string; name: string; qs: string; lang?: Lang }): Promise<SavedResult> {
  const t = err(input.lang ?? "fr");
  if (!isViewPage(input.page)) return { ok: false, error: t.page };
  const page = VIEW_PAGES[input.page];
  await requireCan(page.cap);
  const name = ViewName.safeParse(input.name);
  if (!name.success) return { ok: false, error: t.name };
  // the stored query is what the page itself understood of the address, nothing more
  const query = parseView(page.spec, new URLSearchParams(String(input.qs).slice(0, 2000)));
  const sb = await supabaseServer();
  const { data, error } = await sb.from("admin_views").insert({ page: input.page, name: name.data, query }).select("id").single();
  if (error || !data) return { ok: false, error: t.failed };
  refresh();
  return { ok: true, id: data.id };
}

async function update(id: string, patch: { name?: string; shared?: boolean }, lang: Lang): Promise<SavedResult> {
  const t = err(lang);
  await requireCan("team");
  if (!Id.safeParse(id).success) return { ok: false, error: t.gone };
  const sb = await supabaseServer();
  // RLS lets only the owner update; someone else's row comes back empty, which reads as gone
  const { data, error } = await sb.from("admin_views").update(patch).eq("id", id).select("id");
  if (error) return { ok: false, error: t.failed };
  if (!data?.length) return { ok: false, error: t.gone };
  refresh();
  return { ok: true, id };
}

export async function renameView(id: string, name: string, lang: Lang = "fr"): Promise<SavedResult> {
  const n = ViewName.safeParse(name);
  if (!n.success) return { ok: false, error: err(lang).name };
  return update(id, { name: n.data }, lang);
}

export async function shareView(id: string, shared: boolean, lang: Lang = "fr"): Promise<SavedResult> {
  return update(id, { shared: shared === true }, lang);
}

export async function deleteView(id: string, lang: Lang = "fr"): Promise<SavedResult> {
  const t = err(lang);
  await requireCan("team");
  if (!Id.safeParse(id).success) return { ok: false, error: t.gone };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("admin_views").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: t.failed };
  if (!data?.length) return { ok: false, error: t.gone };
  refresh();
  return { ok: true, id };
}
