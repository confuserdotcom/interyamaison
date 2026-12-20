import "server-only";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import type { Outcome } from "./types";

type NotOk = Exclude<Outcome<unknown, unknown>, { ok: true }>;

/**
 * `screenMessage` in the person's language, for screens whose messages come back already translated
 * (quotes, orders): the French template is translated first, then filled with its `vars`.
 */
export async function spoken(o: NotOk, stale = fr("Page périmée. Rechargez-la.")): Promise<string> {
  const t = await adminT();
  if ("refused" in o) return t(o.refused === "login" ? fr("Session expirée. Reconnectez-vous.") : fr("Vous n’avez pas accès à cette action."));
  if ("malformed" in o) return t(stale);
  if ("invalid" in o) return t(o.invalid, o.vars);
  if ("conflict" in o) return t(o.conflict, o.vars);
  if ("failed" in o) return t(o.failed);
  return t(fr("Confirmation nécessaire."));
}
