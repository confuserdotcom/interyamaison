import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { DEFAULT_SETTINGS, mergeDeep } from "@/lib/shop/settings";
import { cleanOff } from "@/lib/shop/options";
import { supabaseServer } from "@/lib/supabase/server";
import { NO_SLOT, SLOT_STALE_DAYS, oujdaDay, slotLine } from "@/lib/shop/nextSlot";
import { ShopForm } from "./ShopForm";
import { SlotForm, type SlotView } from "./SlotForm";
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
  const now = new Date();
  const slot = s.slot ?? NO_SLOT;
  const line = slotLine(slot, t.lang === "en" ? "en" : "fr", now);
  const setAt = Date.parse(slot.setAt);
  const slotView: SlotView = {
    week: slot.week,
    today: oujdaDay(now),
    updated: Number.isFinite(setAt)
      ? new Intl.DateTimeFormat(t.lang === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca" }).format(setAt)
      : null,
    line,
    hidden: line ? null : !slot.week ? "none" : now.getTime() - setAt > SLOT_STALE_DAYS * 86_400_000 ? "stale" : "past",
  };
  return (
    <>
      <header className="flex flex-col gap-1 pb-4 sm:pb-6">
        <h1 className="text-2xl font-semibold">{t("Réglages boutique")}</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">{t("Paiements, acompte, livraison, choix du configurateur et tarifs du sur-mesure. Tout ce qui est ici s’affiche sur le site.")}</p>
      </header>
      <ShopNav here="/admin/boutique" />
      <SlotForm v={slotView} />
      <ShopForm s={s} />
    </>
  );
}
