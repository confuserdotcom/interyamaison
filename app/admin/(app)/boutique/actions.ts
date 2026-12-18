"use server";
import { updateTag } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { fr } from "@/lib/admin/i18n/core";
import { zonesFromForm } from "@/lib/admin/zonesForm";
import { adminT } from "@/lib/admin/lang-server";

import { type PaymentId, type ShopSettings, DEFAULT_SETTINGS, paymentIds } from "@/lib/shop/settings";
import { type OptionsOff, OPTION_GROUPS, cleanOff, optionGroups } from "@/lib/shop/options";
import { supabaseServer } from "@/lib/supabase/server";

export type ShopState = { seq: number; ok?: string; error?: string };

const num = (v: FormDataEntryValue | null, d: number) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();

export async function saveShop(prev: ShopState, f: FormData): Promise<ShopState> {
  await requireCan("catalogue.write");
  const seq = prev.seq + 1;
  const read = zonesFromForm(f, await adminT());
  if ("error" in read) return { seq, error: read.error };
  const { zones } = read;
  const fragileExtra = num(f.get("fragileExtra"), DEFAULT_SETTINGS.fragileExtra);
  if (!(fragileExtra >= 0)) return { seq, error: fr("Le supplément fragile est un nombre positif ou zéro.") };
  const D = DEFAULT_SETTINGS.large;
  const large = { over: num(f.get("largeOver"), D.over), pct: num(f.get("largePct"), D.pct * 100) / 100, overMore: num(f.get("largeOverMore"), D.overMore), pctMore: num(f.get("largePctMore"), D.pctMore * 100) / 100 };
  if (!(large.over > 0 && large.overMore > large.over)) return { seq, error: fr("Grandes pièces : la deuxième taille doit être plus grande que la première.") };
  if (![large.pct, large.pctMore].every((x) => x >= 0 && x <= 1)) return { seq, error: fr("Grandes pièces : le supplément est un pourcentage entre 0 et 100.") };
  const depositPct = num(f.get("deposit"), 30) / 100;
  if (!(depositPct >= 0 && depositPct <= 1)) return { seq, error: fr("L’acompte est un pourcentage entre 0 et 100.") };
  // the form sends the choices that are ON; what is stored is what is OFF
  const offRaw = Object.fromEntries(optionGroups.map((g) => [g, (OPTION_GROUPS[g] as readonly string[]).filter((id) => f.get(`on_${g}_${id}`) !== "on")]));
  const emptied = optionGroups.find((g) => offRaw[g].length === OPTION_GROUPS[g].length);
  if (emptied) return { seq, error: fr("Configurateur : gardez au moins un choix dans chaque groupe.") };
  const off: OptionsOff = cleanOff(offRaw);
  // the rates are not edited here any more: the price editor (CON-78) owns them, with their history.
  // Keep whatever is stored, read now so a price published a moment ago is not overwritten.
  const sb = await supabaseServer();
  const { data: current } = await sb.from("shop_settings").select("data, version").eq("id", 1).maybeSingle();
  const storedRates = (current?.data as { rates?: unknown } | null)?.rates;
  const data: Omit<ShopSettings, "rates"> & { rates?: ShopSettings["rates"] } = {
    // no stored rates yet: leave the key out, so the site keeps using the defaults and no history row is made for them
    ...(storedRates !== undefined ? { rates: storedRates as ShopSettings["rates"] } : {}), depositPct, zones, fragileExtra, large,
    payments: Object.fromEntries(paymentIds.map((id) => [id, f.get(`pay_${id}`) === "on"])) as Record<PaymentId, boolean>,
    bank: { holder: str(f.get("holder")), bank: str(f.get("bank")), rib: str(f.get("rib")), iban: str(f.get("iban")), swift: str(f.get("swift")) },
    transfer: { name: str(f.get("tname")), cin: str(f.get("tcin")), city: str(f.get("tcity")) },
    paypal: { link: str(f.get("paypal")), eurRate: num(f.get("eurRate"), 10.9) },
    promise: { callbackHours: num(f.get("callback"), 2), guaranteeYears: num(f.get("guarantee"), 2), returnDays: num(f.get("returns"), 7) },
    off,
  };
  if (data.paypal.link && !/^https:\/\/(www\.)?paypal\.me\//.test(data.paypal.link)) return { seq, error: fr("Le lien PayPal doit commencer par https://paypal.me/") };
  if (!Object.values(data.payments).some(Boolean)) return { seq, error: fr("Gardez au moins un moyen de paiement.") };
  // only if nothing was saved since the read above: otherwise a price published in between would be put back
  const { data: saved, error } = await sb.from("shop_settings").update({ data: data as never }).eq("id", 1)
    .eq("version", current?.version ?? 1).select("id");
  if (error) {
    console.error("saveShop", error.message);
    return { seq, error: fr("Enregistrement impossible. Réessayez.") };
  }

  if (!saved?.length) return { seq, error: fr("Les réglages viennent de changer (prix ou autre). Rien n’a été enregistré : réessayez.") };
  updateTag("shop");
  return { seq, ok: fr("Enregistré. Le site est à jour.") };
}
