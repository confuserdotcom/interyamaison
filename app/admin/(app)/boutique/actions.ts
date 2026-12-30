"use server";
import { refresh } from "next/cache";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { screenMessage } from "@/lib/admin/commands/screen";
import { saveShopSettings } from "@/lib/admin/commands/shop/saveShopSettings";
import { requireCan } from "@/lib/auth/session";
import { fr } from "@/lib/admin/i18n/core";
import { zonesFromForm } from "@/lib/admin/zonesForm";
import { adminT } from "@/lib/admin/lang-server";
import { DEFAULT_SETTINGS, paymentIds } from "@/lib/shop/settings";
import { OPTION_GROUPS, isRetired, optionGroups } from "@/lib/shop/options";

export type ShopState = { seq: number; ok?: string; error?: string };

const num = (v: FormDataEntryValue | null, d: number) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();

/**
 * Réglages boutique: reads the form, then runs the `shop.save_settings` command (CON-351), where
 * the rules live. Form-only work stays here: zone rows, percentages typed as 0–100, ticked boxes.
 */
export async function saveShop(prev: ShopState, f: FormData): Promise<ShopState> {
  await requireCan("catalogue.write");
  const seq = prev.seq + 1;
  const read = zonesFromForm(f, await adminT());
  if ("error" in read) return { seq, error: read.error };
  const D = DEFAULT_SETTINGS.large;
  const o = await execute(saveShopSettings, {
    zones: read.zones,
    fragileExtra: num(f.get("fragileExtra"), DEFAULT_SETTINGS.fragileExtra),
    large: { over: num(f.get("largeOver"), D.over), pct: num(f.get("largePct"), D.pct * 100) / 100, overMore: num(f.get("largeOverMore"), D.overMore), pctMore: num(f.get("largePctMore"), D.pctMore * 100) / 100 },
    depositPct: num(f.get("deposit"), 30) / 100,
    // the form sends the choices that are ON; what is stored is what is OFF
    off: Object.fromEntries(optionGroups.map((g) => [g, (OPTION_GROUPS[g] as readonly string[]).filter((id) => !isRetired(g, id) && f.get(`on_${g}_${id}`) !== "on")])),
    payments: Object.fromEntries(paymentIds.map((id) => [id, f.get(`pay_${id}`) === "on"])),
    bank: { holder: str(f.get("holder")), bank: str(f.get("bank")), rib: str(f.get("rib")), iban: str(f.get("iban")), swift: str(f.get("swift")) },
    transfer: { name: str(f.get("tname")), cin: str(f.get("tcin")), city: str(f.get("tcity")) },
    paypal: { link: str(f.get("paypal")), eurRate: num(f.get("eurRate"), 10.9) },
    promise: { callbackHours: num(f.get("callback"), 2), guaranteeYears: num(f.get("guarantee"), 2), returnDays: num(f.get("returns"), 7) },
  }, await commandCtx());
  return o.ok ? { seq, ok: fr("Enregistré. Le site est à jour.") } : { seq, error: screenMessage(o) };
}

export type SlotState = { seq: number; ok?: string; error?: string };

/**
 * Prochain créneau (CON-388): its own small form, so saving it stamps "updated on" without
 * touching the rest. The `shop.save_settings` command checks the date and stamps the time.
 */
export async function saveSlot(prev: SlotState, f: FormData): Promise<SlotState> {
  await requireCan("catalogue.write");
  const seq = prev.seq + 1;
  const o = await execute(saveShopSettings, { slot: { week: str(f.get("week")) } }, await commandCtx());
  if (!o.ok) return { seq, error: screenMessage(o) };
  refresh();
  return { seq, ok: fr("Enregistré. Le site est à jour.") };
}
