import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { DEFAULT_HERO_FILM, isHeroFilm } from "@/lib/heroFilm";
import { supabaseServer } from "@/lib/supabase/server";
import { FilmForm } from "./FilmForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Page d'accueil") };
}

/** the owner picks the film at the top of the site's home page */
export default async function HomePageSettings() {
  await requireCan("company.manage");
  const sb = await supabaseServer();
  const { data, error } = await sb.from("business_facts").select("hero_film").eq("id", 1).maybeSingle();
  if (error) throw new Error(`hero_film: ${error.message}`);
  return <FilmForm current={isHeroFilm(data?.hero_film) ? data.hero_film : DEFAULT_HERO_FILM} />;
}
