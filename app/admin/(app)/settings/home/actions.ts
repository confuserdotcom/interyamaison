"use server";
import { updateTag } from "next/cache";
import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { type HeroFilmId, isHeroFilm } from "@/lib/heroFilm";
import { supabaseServer } from "@/lib/supabase/server";

export type FilmState = { film?: HeroFilmId; ok?: string; error?: string };

/** puts one of the prepared films on the home page (CON-424) */
export async function saveHeroFilm(_: FilmState, form: FormData): Promise<FilmState> {
  await requireCan("company.manage");
  const t = await adminT();
  const film = form.get("film");
  if (!isHeroFilm(film)) return { error: t("Ce film n'est plus proposé. Rechargez la page.") };
  const sb = await supabaseServer();
  // no version check: one choice, so the last person to save wins, and the history keeps both
  const { data, error } = await sb.from("business_facts").update({ hero_film: film }).eq("id", 1).select("hero_film").maybeSingle();
  if (error || !data) {
    console.error("[settings] save hero film", error ?? "no row");
    return { error: t("Enregistrement impossible. Vérifiez la connexion et réessayez.") };
  }
  // Server Action: expire the cached choice now, so the next visitor gets this film
  updateTag("hero-film");
  return { film, ok: t("C'est fait. Ce film passe maintenant sur la page d'accueil.") };
}
