"use server";
import { updateTag } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { type PaymentId, type ShopSettings, type Zone, DEFAULT_SETTINGS, paymentIds } from "@/lib/shop/settings";
import { type OptionsOff, OPTION_GROUPS, cleanOff, optionGroups } from "@/lib/shop/options";
import { supabaseServer } from "@/lib/supabase/server";

export type ShopState = { seq: number; ok?: string; error?: string };

const num = (v: FormDataEntryValue | null, d: number) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();

export async function saveShop(prev: ShopState, f: FormData): Promise<ShopState> {
  await requireCan("catalogue.write");
  const seq = prev.seq + 1;
  const zones: Zone[] = str(f.get("zones")).split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [id, fr, en, price, a, b, hang] = l.split("|").map((x) => x.trim());
    return { id, name: { fr, en: en || fr }, price: price ? Number(price) : 0, days: [Number(a) || 0, Number(b) || Number(a) || 0], hanging: /^(oui|yes|1)$/i.test(hang ?? "") };
  });
  if (!zones.length || zones.some((z) => !/^[a-z0-9-]{2,20}$/.test(z.id) || !z.name.fr)) return { seq, error: "Zones : une ligne par zone, id | nom FR | nom EN | prix | jours min | jours max | pose (oui/non)." };
  // a price typed as "90 DH" or "-90" used to become 0 or be saved as is: refuse it (CON-77)
  const badZone = zones.find((z) => !(z.price >= 0));
  if (badZone) return { seq, error: `Zone « ${badZone.id} » : le prix est un nombre positif ou zéro, en dirhams, sans unité.` };
  const fragileExtra = num(f.get("fragileExtra"), DEFAULT_SETTINGS.fragileExtra);
  if (!(fragileExtra >= 0)) return { seq, error: "Le supplément fragile est un nombre positif ou zéro." };
  const depositPct = num(f.get("deposit"), 30) / 100;
  if (!(depositPct >= 0 && depositPct <= 1)) return { seq, error: "L’acompte est un pourcentage entre 0 et 100." };
  // the form sends the choices that are ON; what is stored is what is OFF
  const offRaw = Object.fromEntries(optionGroups.map((g) => [g, (OPTION_GROUPS[g] as readonly string[]).filter((id) => f.get(`on_${g}_${id}`) !== "on")]));
  const emptied = optionGroups.find((g) => offRaw[g].length === OPTION_GROUPS[g].length);
  if (emptied) return { seq, error: "Configurateur : gardez au moins un choix dans chaque groupe." };
  const off: OptionsOff = cleanOff(offRaw);
  // the rates are not edited here any more: the price editor (CON-78) owns them, with their history.
  // Keep whatever is stored, read now so a price published a moment ago is not overwritten.
  const sb = await supabaseServer();
  const { data: current } = await sb.from("shop_settings").select("data, version").eq("id", 1).maybeSingle();
  const storedRates = (current?.data as { rates?: unknown } | null)?.rates;
  const data: Omit<ShopSettings, "rates"> & { rates?: ShopSettings["rates"] } = {
    // no stored rates yet: leave the key out, so the site keeps using the defaults and no history row is made for them
    ...(storedRates !== undefined ? { rates: storedRates as ShopSettings["rates"] } : {}), depositPct, zones, fragileExtra,
    payments: Object.fromEntries(paymentIds.map((id) => [id, f.get(`pay_${id}`) === "on"])) as Record<PaymentId, boolean>,
    bank: { holder: str(f.get("holder")), bank: str(f.get("bank")), rib: str(f.get("rib")), iban: str(f.get("iban")), swift: str(f.get("swift")) },
    transfer: { name: str(f.get("tname")), cin: str(f.get("tcin")), city: str(f.get("tcity")) },
    paypal: { link: str(f.get("paypal")), eurRate: num(f.get("eurRate"), 10.9) },
    promise: { callbackHours: num(f.get("callback"), 2), guaranteeYears: num(f.get("guarantee"), 2), returnDays: num(f.get("returns"), 7) },
    off,
  };
  if (data.paypal.link && !/^https:\/\/(www\.)?paypal\.me\//.test(data.paypal.link)) return { seq, error: "Le lien PayPal doit commencer par https://paypal.me/" };
  if (!Object.values(data.payments).some(Boolean)) return { seq, error: "Gardez au moins un moyen de paiement." };
  // only if nothing was saved since the read above: otherwise a price published in between would be put back
  const { data: saved, error } = await sb.from("shop_settings").update({ data: data as never }).eq("id", 1)
    .eq("version", current?.version ?? 1).select("id");
  if (error) return { seq, error: `Enregistrement impossible : ${error.message}` };
  if (!saved?.length) return { seq, error: "Les réglages viennent de changer (prix ou autre). Rien n’a été enregistré : réessayez." };
  updateTag("shop");
  return { seq, ok: "Enregistré. Le site est à jour." };
}
