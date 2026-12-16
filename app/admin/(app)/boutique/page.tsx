import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { DEFAULT_SETTINGS, mergeDeep } from "@/lib/shop/settings";
import { cleanOff } from "@/lib/shop/options";
import { supabaseServer } from "@/lib/supabase/server";
import { ShopForm } from "./ShopForm";
import { ShopNav } from "./ShopNav";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Réglages boutique") };
}

export default async function Shop() {
  const t = await adminT();
  await requireCan("catalogue.write");
  const sb = await supabaseServer();
  const { data } = await sb.from("shop_settings").select("data").eq("id", 1).maybeSingle();
  const merged = mergeDeep(DEFAULT_SETTINGS, data?.data ?? {});
  const s = { ...merged, off: cleanOff(merged.off) };
  return (
    <>
      <header className="flex flex-col gap-1 pb-4 sm:pb-6">
        <h1 className="text-2xl font-semibold">{t("Réglages boutique")}</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">{t("Paiements, acompte, livraison, choix du configurateur et tarifs du sur-mesure. Tout ce qui est ici s’affiche sur le site.")}</p>
      </header>
      <ShopNav here="/admin/boutique" />
      <ShopForm s={s} />
    </>
  );
}
