import { requireCan } from "@/lib/auth/session";
import { DEFAULT_SETTINGS, mergeDeep } from "@/lib/shop/settings";
import { cleanOff } from "@/lib/shop/options";
import { supabaseServer } from "@/lib/supabase/server";
import { ShopForm } from "./ShopForm";
import { ShopNav } from "./ShopNav";

export const metadata = { title: "Réglages boutique" };

export default async function Shop() {
  await requireCan("catalogue.write");
  const sb = await supabaseServer();
  const { data } = await sb.from("shop_settings").select("data").eq("id", 1).maybeSingle();
  const merged = mergeDeep(DEFAULT_SETTINGS, data?.data ?? {});
  const s = { ...merged, off: cleanOff(merged.off) };
  return (
    <>
      <header className="page-head"><div><h1>Réglages boutique</h1><p className="meta">Paiements, acompte, livraison, choix du configurateur et tarifs du sur-mesure. Tout ce qui est ici s’affiche sur le site.</p></div></header>
      <ShopNav here="/admin/boutique" />
      <ShopForm s={s} />
    </>
  );
}
