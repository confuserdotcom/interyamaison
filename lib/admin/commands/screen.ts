import { fill, fr } from "@/lib/admin/i18n/core";
import type { Outcome } from "./types";

type NotOk = Exclude<Outcome<unknown, unknown>, { ok: true }>;

/**
 * The one message a screen shows for an outcome that is not ok (French, translated by the screen).
 * `malformed` means the page sent an old shape, hence "reload"; a screen may name it better (`stale`).
 * `confirm` is not an error: screens that can confirm handle it before calling this.
 */
export function screenMessage(o: NotOk, stale = fr("Page périmée. Rechargez-la.")): string {
  if ("refused" in o) return o.refused === "login" ? fr("Session expirée. Reconnectez-vous.") : fr("Vous n’avez pas accès à cette action.");
  if ("malformed" in o) return stale;
  if ("invalid" in o) return fill(o.invalid, o.vars);
  if ("conflict" in o) return fill(o.conflict, o.vars);
  if ("failed" in o) return o.failed;
  return fr("Confirmation nécessaire.");
}
