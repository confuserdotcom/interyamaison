"use server";
import { fr, type T } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { revalidatePath, updateTag } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { DEFAULT_RATES, type Rates } from "@/lib/shop/pricing";
import { diffRates } from "@/lib/shop/rateEdit";
import { type ExampleResult, priceExamples } from "@/lib/shop/rateExamples";
import { mergeDeep, parseRates } from "@/lib/shop/settings";
import { supabaseServer } from "@/lib/supabase/server";

export type PublishResult = { ok: true; version: number } | { ok: false; error: string };
export type PreviewResult = { ok: true; examples: ExampleResult[]; changes: number } | { ok: false; error: string };

/** the rates now on the site, and the version of the settings they came from */
async function live() {
  const sb = await supabaseServer();
  const { data } = await sb.from("shop_settings").select("data, version").eq("id", 1).maybeSingle();
  const stored = (data?.data as { rates?: unknown } | null)?.rates;
  return { rates: mergeDeep(DEFAULT_RATES, stored ?? {}) as Rates, version: data?.version ?? 1 };
}

/** every rate is checked the same way wherever it came from: all keys, all numbers, none negative (CON-77) */
function checked(raw: unknown, t: T): { ok: true; rates: Rates } | { ok: false; error: string } {
  const r = parseRates(JSON.stringify(raw ?? null));
  if (r.ok) return r;
  return { ok: false, error: r.field ? t("Le tarif « {field} » n'est pas valide. Rien n'a été enregistré.", { field: r.field }) : t("Ces tarifs ne sont pas valides. Rien n'a été enregistré.") };
}

/**
 * The example pieces priced before (what is live) and after (the draft). The prices come from
 * priceFor on the server, never from a formula in the form.
 */
export async function previewPrices(draft: unknown): Promise<PreviewResult> {
  await requireCan("catalogue.write");
  const c = checked(draft, await adminT());
  if (!c.ok) return c;
  const { rates } = await live();
  return { ok: true, examples: priceExamples(rates, c.rates), changes: diffRates(rates, c.rates).length };
}

async function publish(rates: Rates, expected: number, note: string | null, restoredFrom: string | null): Promise<PublishResult> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("publish_shop_rates", {
    p_rates: rates as never, p_expected_version: expected, p_note: note ?? undefined, p_restored_from: restoredFrom ?? undefined,
  });
  if (error) {
    if (error.code === "40001") return { ok: false, error: fr("Les prix ou les réglages de la boutique ont changé depuis l'ouverture de cette page. Rien n'a été mis en ligne : rechargez la page pour repartir des prix actuels.") };
    if (error.code === "42501") return { ok: false, error: fr("Vous n'avez pas le droit de changer les prix, ou la double vérification n'est pas terminée.") };
    return { ok: false, error: fr("Les prix n'ont pas été mis en ligne. Réessayez.") };
  }
  updateTag("shop");
  revalidatePath("/admin/boutique/prix");
  return { ok: true, version: data as number };
}

/** put a draft on the site: the role and second step are checked here and again in the database function */
export async function publishPrices(draft: unknown, expectedVersion: number, note: string): Promise<PublishResult> {
  await requireCan("catalogue.write");
  const c = checked(draft, await adminT());
  if (!c.ok) return c;
  if (!Number.isInteger(expectedVersion)) return { ok: false, error: fr("Page périmée. Rechargez-la.") };
  const { rates } = await live();
  if (!diffRates(rates, c.rates).length) return { ok: false, error: fr("Aucun prix ne change.") };
  return publish(c.rates, expectedVersion, note.trim().slice(0, 200) || null, null);
}

/** publish an old set again, as a new one: the history only grows */
export async function restorePrices(setId: string, expectedVersion: number): Promise<PublishResult> {
  await requireCan("catalogue.write");
  if (!/^[0-9a-f-]{36}$/.test(setId) || !Number.isInteger(expectedVersion)) return { ok: false, error: fr("Jeu de prix inconnu.") };
  const sb = await supabaseServer();
  const { data } = await sb.from("shop_rate_sets").select("rates").eq("id", setId).maybeSingle();
  if (!data) return { ok: false, error: fr("Jeu de prix inconnu.") };
  // an old set may lack a rate added since: fill it from the defaults, then check it like any other
  const c = checked(mergeDeep(DEFAULT_RATES, data.rates), await adminT());
  if (!c.ok) return { ok: false, error: fr("Ce jeu de prix n'est plus valide et ne peut pas être remis en ligne.") };
  if (!diffRates((await live()).rates, c.rates).length) return { ok: false, error: fr("Ces prix sont déjà ceux en ligne.") };
  return publish(c.rates, expectedVersion, "Retour à un ancien jeu de prix", setId);
}
