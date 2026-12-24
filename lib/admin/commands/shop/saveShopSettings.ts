import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { OPTION_GROUPS, type OptionGroup, cleanOff, optionGroups } from "@/lib/shop/options";
import { NO_SLOT, mondayOf, oujdaDay } from "@/lib/shop/nextSlot";
import { type ShopSettings, DEFAULT_SETTINGS, mergeDeep, paymentIds } from "@/lib/shop/settings";
import { command } from "../types";

const nonneg = z.number().nonnegative();
const zone = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,20}$/),
  name: z.object({ fr: z.string().trim().min(1).max(120), en: z.string().trim().max(120) }),
  price: nonneg,
  days: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]),
  hanging: z.boolean(),
});
const text = z.string().trim().max(500);

/**
 * Every field is optional: what is not sent keeps its stored value, so the assistant changes the
 * deposit without sending the bank details back. The screen sends everything. The rates are not
 * here: the price editor owns them, with their history (prices.publish).
 */
const input = z.object({
  depositPct: z.number().optional(),
  zones: z.array(zone).min(1).max(50).optional(),
  fragileExtra: z.number().optional(),
  large: z.object({ over: z.number(), pct: z.number(), overMore: z.number(), pctMore: z.number() }).optional(),
  payments: z.object(Object.fromEntries(paymentIds.map((id) => [id, z.boolean()])) as Record<(typeof paymentIds)[number], z.ZodBoolean>).optional(),
  bank: z.object({ holder: text, bank: text, rib: text, iban: text, swift: text }).optional(),
  transfer: z.object({ name: text, cin: text, city: text }).optional(),
  paypal: z.object({ link: text, eurRate: z.number() }).optional(),
  promise: z.object({ callbackHours: z.number(), guaranteeYears: z.number(), returnDays: z.number() }).optional(),
  /** configurator choices switched off, per group; a group not sent keeps its stored value */
  off: z.object(Object.fromEntries(optionGroups.map((g) => [g, z.array(z.string()).optional()])) as Record<OptionGroup, z.ZodOptional<z.ZodArray<z.ZodString>>>).optional(),
  /** the next free atelier slot: any day of that week, or "" for none; the time it was saved is stamped here (CON-388) */
  slot: z.object({ week: z.string().trim() }).optional(),
});
type Input = z.infer<typeof input>;

/**
 * The shop's settings: deposit, delivery zones, payments, bank details, promises and the
 * configurator choices switched off (CON-177, CON-299), and the next free atelier slot (CON-388). Rung "tap": payments and money (D1).
 * Saved only if nothing changed since it was read, so a price published in between is not put back.
 */
export const saveShopSettings = command<Input, { version: number }>({
  name: "shop.save_settings",
  cap: "catalogue.write",
  rung: "tap",
  label: { fr: "Changer les réglages de la boutique (acompte, livraison, paiements, prochain créneau)", en: "Change the shop settings (deposit, delivery, payments, next free slot)" },
  input,
  async run(ctx, sent) {
    const { fragileExtra, large, depositPct, off: offSent, slot: slotSent, ...rest } = sent;
    if (slotSent?.week) {
      const monday = mondayOf(slotSent.week);
      if (!monday) return { ok: false, invalid: fr("Prochain créneau : la date n’est pas lisible.") };
      if (monday < mondayOf(oujdaDay(new Date()))!) return { ok: false, invalid: fr("Prochain créneau : cette semaine est déjà passée.") };
    }
    if (fragileExtra !== undefined && !(fragileExtra >= 0)) return { ok: false, invalid: fr("Le supplément fragile est un nombre positif ou zéro.") };
    if (large && !(large.over > 0 && large.overMore > large.over)) return { ok: false, invalid: fr("Grandes pièces : la deuxième taille doit être plus grande que la première.") };
    if (large && ![large.pct, large.pctMore].every((x) => x >= 0 && x <= 1)) return { ok: false, invalid: fr("Grandes pièces : le supplément est un pourcentage entre 0 et 100.") };
    if (depositPct !== undefined && !(depositPct >= 0 && depositPct <= 1)) return { ok: false, invalid: fr("L’acompte est un pourcentage entre 0 et 100.") };
    if (offSent && optionGroups.some((g) => new Set((offSent[g] ?? []).filter((id) => (OPTION_GROUPS[g] as readonly string[]).includes(id))).size === OPTION_GROUPS[g].length)) {
      return { ok: false, invalid: fr("Configurateur : gardez au moins un choix dans chaque groupe.") };
    }
    if (sent.zones && new Set(sent.zones.map((z) => z.id)).size !== sent.zones.length) return { ok: false, invalid: fr("Deux zones ont le même code.") };
    if (sent.zones?.some((z) => z.days[1] < z.days[0])) return { ok: false, invalid: fr("Le délai maximum d’une zone est plus court que le minimum.") };

    const { data: current, error: readError } = await ctx.sb.from("shop_settings").select("data, version").eq("id", 1).maybeSingle();
    if (readError) { console.error("saveShopSettings read", readError.message); return { ok: false, failed: fr("Enregistrement impossible. Réessayez.") }; }
    const stored = (current?.data ?? {}) as Partial<ShopSettings>;
    const base = mergeDeep(DEFAULT_SETTINGS, stored);
    const { rates: _rates, ...kept } = base;
    void _rates;
    const data: Omit<ShopSettings, "rates"> & { rates?: ShopSettings["rates"] } = {
      // no stored rates yet: leave the key out, so the site keeps using the defaults and no history row is made for them
      ...(stored.rates !== undefined ? { rates: stored.rates } : {}),
      ...kept,
      ...rest,
      ...(fragileExtra !== undefined ? { fragileExtra } : {}),
      ...(large ? { large } : {}),
      ...(depositPct !== undefined ? { depositPct } : {}),
      ...(offSent ? { off: cleanOff({ ...base.off, ...offSent }) } : {}),
      ...(slotSent ? { slot: slotSent.week ? { week: slotSent.week, setAt: new Date().toISOString() } : NO_SLOT } : {}),
    };
    if (data.paypal.link && !/^https:\/\/(www\.)?paypal\.me\//.test(data.paypal.link)) return { ok: false, invalid: fr("Le lien PayPal doit commencer par https://paypal.me/") };
    if (!Object.values(data.payments).some(Boolean)) return { ok: false, invalid: fr("Gardez au moins un moyen de paiement.") };

    const { data: saved, error } = await ctx.sb.from("shop_settings").update({ data: data as never }).eq("id", 1).eq("version", current?.version ?? 1).select("version");
    if (error) { console.error("saveShopSettings", error.message); return { ok: false, failed: fr("Enregistrement impossible. Réessayez.") }; }
    if (!saved?.length) return { ok: false, conflict: fr("Les réglages viennent de changer (prix ou autre). Rien n’a été enregistré : réessayez.") };
    ctx.refresh.tag("shop");
    return { ok: true, value: { version: saved[0].version } };
  },
});
