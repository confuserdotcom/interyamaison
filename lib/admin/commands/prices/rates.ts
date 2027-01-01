import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { DEFAULT_RATES, type Rates } from "@/lib/shop/pricing";
import { RATE_FIELDS } from "@/lib/shop/rateEdit";
import { mergeDeep } from "@/lib/shop/settings";
import { parseRates } from "@/lib/shop/parseRates";
import type { Ctx, Outcome } from "../types";

/**
 * What the price commands share (CON-329). A draft comes one of two ways: the whole set of rates
 * (the price editor sends what it shows), or only the rates that change (`changes`: the assistant
 * says "glass +10 %" as 3 numbers, not 80, in one call). Either way it is checked the same way
 * (CON-77), and preview and publish build it with the same function, so what was shown is what goes online.
 */

const PATHS = RATE_FIELDS.map((f) => f.path) as [string, ...string[]];

/** one object, not a union: a tool's input schema must be an object at the top (Claude API) */
export const draftFields = z.object({
  rates: z.record(z.string(), z.unknown()).optional(),
  changes: z.array(z.object({ path: z.enum(PATHS), to: z.number().nonnegative() })).min(1).max(RATE_FIELDS.length).optional(),
});
/** exactly one of the two */
export const oneDraft = (d: { rates?: unknown; changes?: unknown }) => (d.rates === undefined) !== (d.changes === undefined);
export const draftInput = draftFields.refine(oneDraft, { message: "rates or changes, not both" });
export type DraftInput = z.infer<typeof draftInput>;

/** the rates now on the site, and the version of the settings they came from */
export async function liveRates(ctx: Ctx): Promise<{ rates: Rates; version: number }> {
  const { data } = await ctx.sb.from("shop_settings").select("data, version").eq("id", 1).maybeSingle();
  const stored = (data?.data as { rates?: unknown } | null)?.rates;
  return { rates: mergeDeep(DEFAULT_RATES, stored ?? {}) as Rates, version: data?.version ?? 1 };
}

/** every rate is checked the same way wherever it came from: all keys, all numbers, none negative (CON-77) */
export function checkedRates(raw: unknown): Outcome<Rates> {
  const r = parseRates(JSON.stringify(raw ?? null));
  if (r.ok) return { ok: true, value: r.rates };
  return r.field
    ? { ok: false, invalid: fr("Le tarif « {field} » n'est pas valide. Rien n'a été enregistré."), vars: { field: r.field } }
    : { ok: false, invalid: fr("Ces tarifs ne sont pas valides. Rien n'a été enregistré.") };
}

/** the draft as a full set of rates: sent whole, or the live rates with the changes written in */
export function draftRates(live: Rates, d: DraftInput): Outcome<Rates> {
  if (!d.changes) return checkedRates(d.rates);
  const next = structuredClone(live) as unknown as Record<string, unknown>;
  for (const { path, to } of d.changes) {
    const keys = path.split(".");
    const last = keys.pop()!;
    (keys.reduce((o, k) => o[k] as Record<string, unknown>, next) as Record<string, unknown>)[last] = to;
  }
  return checkedRates(next);
}

/** the one write path: the database function checks the person and the version again, and keeps the history */
export async function publishRates(ctx: Ctx, rates: Rates, expected: number, note: string | null, restoredFrom: string | null): Promise<Outcome<{ version: number }>> {
  const { data, error } = await ctx.sb.rpc("publish_shop_rates", {
    p_rates: rates as never, p_expected_version: expected, p_note: note ?? undefined, p_restored_from: restoredFrom ?? undefined,
  });
  if (error) {
    if (error.code === "40001") return { ok: false, conflict: fr("Les prix ou les réglages de la boutique ont changé depuis l'ouverture de cette page. Rien n'a été mis en ligne : rechargez la page pour repartir des prix actuels.") };
    // the session passed the gate but the database refused: the role or the second step changed in between
    if (error.code === "42501") return { ok: false, invalid: fr("Vous n'avez pas le droit de changer les prix, ou la double vérification n'est pas terminée.") };
    console.error("publishRates", error.message);
    return { ok: false, failed: fr("Les prix n'ont pas été mis en ligne. Réessayez.") };
  }
  ctx.refresh.tag("shop");
  ctx.refresh.path("/admin/boutique/prix");
  return { ok: true, value: { version: data as number } };
}
