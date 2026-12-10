"use server";
import { revalidatePath, updateTag } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { getProducts } from "@/lib/shop/data";
import { DEFAULT_RATES, type Rates } from "@/lib/shop/pricing";
import { type Preview, type PromoField, parsePromoForm, previewPromo } from "@/lib/shop/promoAdmin";
import { mergeDeep } from "@/lib/shop/settings";
import { supabaseServer } from "@/lib/supabase/server";

type Lang = "fr" | "en";
export type SaveResult = { ok: true; id: string; version: number } | { ok: false; error: string; errors?: Partial<Record<PromoField, string>> };
export type PreviewResult = { ok: true; preview: Preview } | { ok: false; errors: Partial<Record<PromoField, string>> };
export type CapResult = { ok: true; version: number } | { ok: false; error: string };

const MSG = {
  fr: {
    stale: "Cette promotion a changé depuis l'ouverture de la page. Rien n'a été enregistré : rechargez la page.",
    denied: "Vous n'avez pas le droit de gérer les promotions, ou la double vérification n'est pas terminée.",
    overCap: (cap: string) => `Au-dessus du plafond fixé par le propriétaire (${cap}). Baissez la remise, ou demandez au propriétaire de relever le plafond.`,
    failed: "La promotion n'a pas été enregistrée. Réessayez.",
    unknown: "Promotion introuvable.",
    capDenied: "Seul le propriétaire, après la double vérification, change le plafond.",
    capBad: "Un pourcentage de 1 à 90, et un montant plus grand que 0.",
    capStale: "Le plafond a changé depuis l'ouverture de la page. Rechargez-la.",
    capFailed: "Le plafond n'a pas été enregistré. Réessayez.",
  },
  en: {
    stale: "This promotion changed since the page was opened. Nothing was saved: reload the page.",
    denied: "You may not manage promotions, or the second sign-in step is not done.",
    overCap: (cap: string) => `Above the cap the owner set (${cap}). Lower the discount, or ask the owner to raise the cap.`,
    failed: "The promotion was not saved. Try again.",
    unknown: "Promotion not found.",
    capDenied: "Only the owner, after the second sign-in step, changes the cap.",
    capBad: "A percentage from 1 to 90, and an amount above 0.",
    capStale: "The cap changed since the page was opened. Reload it.",
    capFailed: "The cap was not saved. Try again.",
  },
} as const;

const isId = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s);
const langOf = (l: unknown): Lang => (l === "en" ? "en" : "fr");

/** the database's refusal, in words a person reads; the cap's trigger sends its limit in `details` */
function refusal(error: { code?: string; message?: string; details?: string }, lang: Lang): string {
  const m = MSG[lang];
  if (error.message === "promotion_over_cap") return m.overCap(error.details ?? "");
  if (error.code === "42501") return m.denied;
  return m.failed;
}

/** every change shows on the shop at once: the public promotions live in the "shop" cache */
function refresh() {
  updateTag("shop");
  revalidatePath("/admin/boutique/promotions");
}

async function liveRates(): Promise<Rates> {
  const sb = await supabaseServer();
  const { data } = await sb.from("shop_settings").select("data").eq("id", 1).maybeSingle();
  return mergeDeep(DEFAULT_RATES, (data?.data as { rates?: unknown } | null)?.rates ?? {}) as Rates;
}

/** what the promotion in the form would do, priced on the server with priceFor */
export async function previewPromotion(form: unknown, lang?: Lang): Promise<PreviewResult> {
  await requireCan("catalogue.write");
  const p = parsePromoForm(form, langOf(lang));
  if (!p.ok) return { ok: false, errors: p.errors };
  const r = p.row;
  const [products, rates] = await Promise.all([getProducts(), liveRates()]);
  const preview = previewPromo(
    { id: "preview", name: r.name, scope: r.scope, categories: r.categories, products: r.products, kind: r.kind, value: r.value, startsAt: r.starts_at, endsAt: r.ends_at, code: r.code, active: true },
    products, rates,
  );
  return { ok: true, preview };
}

/**
 * Create a promotion (it runs from its start date), or change one. A change names the version
 * the page was opened on: someone else's save in between refuses this one rather than overwriting it.
 * Owner and manager only, checked here and again by row-level security; the cap is checked by the database.
 */
export async function savePromotion(form: unknown, target: { id: string; version: number } | null, lang?: Lang): Promise<SaveResult> {
  await requireCan("catalogue.write");
  const l = langOf(lang);
  const p = parsePromoForm(form, l);
  if (!p.ok) return { ok: false, error: Object.values(p.errors)[0] ?? MSG[l].failed, errors: p.errors };
  const sb = await supabaseServer();
  if (!target) {
    const { data, error } = await sb.from("promotions").insert({ ...p.row, active: true }).select("id, version").single();
    if (error || !data) return { ok: false, error: error ? refusal(error, l) : MSG[l].failed };
    refresh();
    return { ok: true, id: data.id, version: data.version };
  }
  if (!isId(target.id) || !Number.isInteger(target.version)) return { ok: false, error: MSG[l].unknown };
  const { data, error } = await sb.from("promotions").update(p.row).eq("id", target.id).eq("version", target.version).select("id, version");
  if (error) return { ok: false, error: refusal(error, l) };
  if (!data?.length) return { ok: false, error: MSG[l].stale };
  refresh();
  return { ok: true, id: data[0].id, version: data[0].version };
}

/** switch on or off; switching off is how a promotion ends early (rows are never deleted) */
export async function setPromotionActive(id: string, version: number, active: boolean, lang?: Lang): Promise<SaveResult> {
  await requireCan("catalogue.write");
  const l = langOf(lang);
  if (!isId(id) || !Number.isInteger(version) || typeof active !== "boolean") return { ok: false, error: MSG[l].unknown };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("promotions").update({ active }).eq("id", id).eq("version", version).select("id, version");
  if (error) return { ok: false, error: refusal(error, l) };
  if (!data?.length) return { ok: false, error: MSG[l].stale };
  refresh();
  return { ok: true, id: data[0].id, version: data[0].version };
}

/** the owner's cap (ADR 0006): company.manage is the owner's alone; the database checks it again */
export async function setPromotionCap(maxPercent: number, maxAmount: number, version: number, lang?: Lang): Promise<CapResult> {
  await requireCan("company.manage");
  const l = langOf(lang);
  if (!(Number.isFinite(maxPercent) && maxPercent >= 1 && maxPercent <= 90 && Number.isFinite(maxAmount) && maxAmount > 0 && maxAmount < 100_000_000)) {
    return { ok: false, error: MSG[l].capBad };
  }
  if (!Number.isInteger(version)) return { ok: false, error: MSG[l].capStale };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("promotion_limits")
    .update({ max_percent: Math.round(maxPercent * 100) / 100, max_amount: Math.round(maxAmount * 100) / 100 })
    .eq("id", 1).eq("version", version).select("version");
  if (error) return { ok: false, error: error.code === "42501" ? MSG[l].capDenied : MSG[l].capFailed };
  if (!data?.length) return { ok: false, error: MSG[l].capStale };
  revalidatePath("/admin/boutique/promotions");
  return { ok: true, version: data[0].version };
}
