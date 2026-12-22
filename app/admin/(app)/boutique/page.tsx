import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { DEFAULT_SETTINGS, mergeDeep } from "@/lib/shop/settings";
import { cleanOff } from "@/lib/shop/options";
import { supabaseServer } from "@/lib/supabase/server";
import { NO_SLOT, SLOT_STALE_DAYS, mondayOf, oujdaDay, slotLine } from "@/lib/shop/nextSlot";
import { ATELIER_AT_ONCE, type SlotBoardRow, suggestSlot } from "@/lib/shop/slotSuggestion";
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
  const [{ data }, board] = await Promise.all([
    sb.from("shop_settings").select("data").eq("id", 1).maybeSingle(),
    // the orders still to make, for the suggested slot (CON-409); no price or client is read
    sb.from("production_board").select("status, due_on, created_at").in("status", ["confirmed", "in_production"]).limit(2000),
  ]);
  const merged = mergeDeep(DEFAULT_SETTINGS, data?.data ?? {});
  const s = { ...merged, off: cleanOff(merged.off) };
  const now = new Date();
  const slot = s.slot ?? NO_SLOT;
  const lang = t.lang === "en" ? "en" : "fr";
  const line = slotLine(slot, lang, now);
  const setAt = Date.parse(slot.setAt);
  const today = oujdaDay(now);
  const suggestion = board.error ? null : suggestSlot((board.data ?? []) as SlotBoardRow[], today);
  const slotView: SlotView = {
    week: slot.week,
    today,
    updated: Number.isFinite(setAt)
      ? new Intl.DateTimeFormat(t.lang === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca" }).format(setAt)
      : null,
    line,
    hidden: line ? null : !slot.week ? "none" : now.getTime() - setAt > SLOT_STALE_DAYS * 86_400_000 ? "stale" : "past",
    suggested: board.error ? "failed" : suggestion && {
      monday: suggestion.monday,
      thisWeek: suggestion.monday === mondayOf(today),
      day: new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", ...(suggestion.monday.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }), timeZone: "UTC" })
        .format(new Date(`${suggestion.monday}T00:00:00Z`)),
      counted: suggestion.counted,
      skipped: suggestion.skipped,
      atOnce: ATELIER_AT_ONCE,
      // already the week the site shows: nothing to use
      same: !!line && mondayOf(slot.week) === suggestion.monday,
    },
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
