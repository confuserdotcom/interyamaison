import type { Outcome } from "../types";

type DbError = { message?: string } | null | undefined;

/**
 * A stock or purchasing refusal as an outcome. `words` is the domain's own list (stockRefusal,
 * purchaseRefusal): "stale" is someone else's change, an error it does not know is worth a retry,
 * anything else is a reason the person can act on.
 */
export function refusedIn(words: (e: DbError) => string, e: DbError): Exclude<Outcome<never>, { ok: true }> {
  const text = words(e);
  if (e?.message === "stale") return { ok: false, conflict: text };
  return text === words(null) ? { ok: false, failed: text } : { ok: false, invalid: text };
}
