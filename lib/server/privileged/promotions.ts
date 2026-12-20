import "server-only";
import { PROMO_COLUMNS } from "@/lib/shop/promotionRows";
import { supabaseService } from "@/lib/supabase/service";
import { serviceConfigured } from "./configured";

/*
 * Promotions a visitor may not list: the ones behind a code, and the ones not started yet.
 *
 * The gate: promotionsByCode() answers only for a whole code the visitor typed, so codes cannot be
 * listed; a failure means "no promotion". promotionDatesBetween() returns dates only, and only the
 * cron asks, after its secret was checked.
 */

/** rows for rowToPromotion() */
export async function promotionsByCode(code: string, signal: AbortSignal): Promise<unknown[]> {
  if (!/^[A-Z0-9]{3,24}$/.test(code) || !serviceConfigured()) return [];
  try {
    const { data, error } = await supabaseService().from("promotions").select(PROMO_COLUMNS).eq("code", code).eq("active", true).abortSignal(signal);
    return error ? [] : data ?? [];
  } catch {
    return [];
  }
}

/** start and end of promotions that started or ended after `since`, up to `now` */
export async function promotionDatesBetween(since: Date, now: Date) {
  const [a, b] = [since.toISOString(), now.toISOString()];
  const { data, error } = await supabaseService().from("promotions").select("starts_at, ends_at")
    .or(`and(starts_at.gt.${a},starts_at.lte.${b}),and(ends_at.gt.${a},ends_at.lte.${b})`).limit(5);
  if (error) throw new Error(error.message);
  return data ?? [];
}
