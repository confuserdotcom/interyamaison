"use server";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { previewPromotion as previewCommand } from "@/lib/admin/commands/promotions/previewPromotion";
import { savePromotion as saveCommand } from "@/lib/admin/commands/promotions/savePromotion";
import { setPromotionActive as activeCommand } from "@/lib/admin/commands/promotions/setPromotionActive";
import { setPromotionCap as capCommand } from "@/lib/admin/commands/promotions/setPromotionCap";
import { PROMO_WORDS, promoSay } from "@/lib/admin/commands/promotions/words";
import { screenMessage } from "@/lib/admin/commands/screen";
import type { Outcome } from "@/lib/admin/commands/types";
import { requireCan } from "@/lib/auth/session";
import { type Preview, type PromoField, parsePromoForm } from "@/lib/shop/promoAdmin";

type Lang = "fr" | "en";
export type SaveResult = { ok: true; id: string; version: number } | { ok: false; error: string; errors?: Partial<Record<PromoField, string>> };
export type PreviewResult = { ok: true; preview: Preview } | { ok: false; errors: Partial<Record<PromoField, string>> };
export type CapResult = { ok: true; version: number } | { ok: false; error: string };

// The promotions screen's actions run the promotions.* commands (CON-329); the rules live there.
// The commands answer in French; the screen shows these replies as is, so they are put in its language here.

const langOf = (l: unknown): Lang => (l === "en" ? "en" : "fr");
type NotOk = Exclude<Outcome<unknown>, { ok: true }>;

/** the one message for an outcome, in the screen's language; `stale` names a page sent in an old shape */
const say = (o: NotOk, l: Lang, stale: string) =>
  "invalid" in o ? promoSay(l, o.invalid, o.vars) : promoSay(l, screenMessage(o, stale));

/** the field messages, in the screen's language: the form is read again, which is cheap and pure */
const fieldErrors = (form: unknown, l: Lang) => { const p = parsePromoForm(form, l); return p.ok ? undefined : p.errors; };

/** what the promotion in the form would do, priced on the server with priceFor */
export async function previewPromotion(form: unknown, lang?: Lang): Promise<PreviewResult> {
  await requireCan("catalogue.write");
  const o = await execute(previewCommand, form, await commandCtx());
  return o.ok ? { ok: true, preview: o.value } : { ok: false, errors: fieldErrors(form, langOf(lang)) ?? {} };
}

/** create a promotion, or change one at the version the page was opened on */
export async function savePromotion(form: unknown, target: { id: string; version: number } | null, lang?: Lang): Promise<SaveResult> {
  await requireCan("catalogue.write");
  const l = langOf(lang);
  const o = await execute(saveCommand, { form, target }, await commandCtx());
  if (o.ok) return { ok: true, ...o.value };
  // a form the command could not read, or a field it refused: one message per field, as before
  const errors = "malformed" in o || ("invalid" in o && o.fields) ? fieldErrors(form, l) : undefined;
  if (errors) return { ok: false, error: Object.values(errors)[0] ?? PROMO_WORDS[l].failed, errors };
  return { ok: false, error: say(o, l, PROMO_WORDS.fr.unknown) };
}

/** switch on or off; switching off is how a promotion ends early (rows are never deleted) */
export async function setPromotionActive(id: string, version: number, active: boolean, lang?: Lang): Promise<SaveResult> {
  await requireCan("catalogue.write");
  const o = await execute(activeCommand, { id, version, active }, await commandCtx());
  return o.ok ? { ok: true, ...o.value } : { ok: false, error: say(o, langOf(lang), PROMO_WORDS.fr.unknown) };
}

/** the owner's cap (ADR 0006): company.manage is the owner's alone; the database checks it again */
export async function setPromotionCap(maxPercent: number, maxAmount: number, version: number, lang?: Lang): Promise<CapResult> {
  await requireCan("company.manage");
  const o = await execute(capCommand, { maxPercent, maxAmount, version }, await commandCtx());
  if (o.ok) return { ok: true, version: o.value.version };
  // a number that is not a number is a bad cap; a version that is not one is an old page
  const stale = "malformed" in o && o.malformed.some((m) => !m.startsWith("version")) ? PROMO_WORDS.fr.capBad : PROMO_WORDS.fr.capStale;
  return { ok: false, error: say(o, langOf(lang), stale) };
}
