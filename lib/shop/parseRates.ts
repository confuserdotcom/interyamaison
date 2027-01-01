import { z } from "zod";
import { DEFAULT_RATES, type Rates } from "./pricing";
import { isObj } from "./settings";

// The rates as the owner saves them: exactly the keys of DEFAULT_RATES, each a number of 0 or
// more. Built from the defaults, so a rate added there is checked here too. Strict on purpose:
// mergeDeep would swap a misspelled key or a number typed as text for the default TEST price
// and say "Enregistré" (CON-77).
type Shape = z.ZodType;
const schemaOf = (v: unknown): Shape =>
  isObj(v) ? z.strictObject(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, schemaOf(x)]))) : z.number().nonnegative();
const RATES_SCHEMA = schemaOf(DEFAULT_RATES);

/** the rates typed in Réglages boutique, refused whole when one is wrong; `field` names it (null: not JSON) */
export function parseRates(text: string): { ok: true; rates: Rates } | { ok: false; field: string | null } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, field: null }; }
  const r = RATES_SCHEMA.safeParse(raw);
  if (r.success) return { ok: true, rates: r.data as Rates };
  const issue = r.error.issues[0];
  const path = [...issue.path, ...(issue.code === "unrecognized_keys" ? issue.keys.slice(0, 1) : [])];
  return { ok: false, field: path.join(".") || "" };
}
