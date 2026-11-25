import { requireManager } from "@/lib/auth/session";
import { DEFAULT_SETTINGS, mergeDeep } from "@/lib/shop/settings";
import { supabaseServer } from "@/lib/supabase/server";
import { ShopForm } from "./ShopForm";

export const metadata = { title: "Boutique" };

export default async function Shop() {
  await requireManager();
  const sb = await supabaseServer();
  const { data } = await sb.from("shop_settings").select("data").eq("id", 1).maybeSingle();
  const s = mergeDeep(DEFAULT_SETTINGS, data?.data ?? {});
  return (
    <>
      <header className="page-head"><div><h1>Boutique</h1><p className="meta">Paiements, acompte, livraison et tarifs du sur-mesure. Tout ce qui est ici s’affiche sur le site.</p></div></header>
      <ShopForm s={s} />
    </>
  );
}
