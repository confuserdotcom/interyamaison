import type { T, Vars } from "@/lib/admin/i18n/core";
import { formatMAD } from "@/lib/money";
import { refusal } from "@/lib/quotes/labels";

/**
 * Runs a helper that speaks through a `t` (parseLines, refusal…) and keeps its French template and
 * its values apart, so a command answers `{ invalid, vars }` and the screen translates before filling.
 */
export function said(speak: (t: T) => string): { text: string; vars?: Vars } {
  let vars: Vars | undefined;
  const t = ((s: string, v?: Vars) => { vars = v; return s; }) as T;
  t.n = (count, one, many, v) => { vars = { n: count, ...v }; return Math.abs(count) < 2 ? one : many; };
  t.lang = "fr";
  const text = speak(t);
  return { text, vars };
}

const RETRY = "Le changement n'a pas été enregistré. Réessayez.";

/**
 * A database refusal (quotes, orders, payments: `refusal` in lib/quotes/labels.ts) as an outcome:
 * a reason the person can act on is `invalid`; anything else is `failed`, safe to try again.
 */
export function refusedBy(e: { message?: string; code?: string; details?: string } | null | undefined): { ok: false; invalid: string; vars?: Vars } | { ok: false; failed: string } {
  const r = said((t) => refusal(e, formatMAD, e?.details, t));
  return r.text === RETRY ? { ok: false, failed: r.text } : { ok: false, invalid: r.text, vars: r.vars };
}

/** `invalid` naming the one field to correct, with the same message on the field */
export const invalidField = (field: string, message: string): { ok: false; invalid: string; fields: Record<string, string> } =>
  ({ ok: false, invalid: message, fields: { [field]: message } });
