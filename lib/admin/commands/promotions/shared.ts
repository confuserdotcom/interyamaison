import { z } from "zod";
import { DEFAULT_RATES, type Rates } from "@/lib/shop/pricing";
import { mergeDeep } from "@/lib/shop/settings";
import type { Ctx, Outcome } from "../types";
import { PROMO_WORDS } from "./words";

const W = PROMO_WORDS.fr;

/** a promotion as the page last read it: a save names the version it was made from */
export const promoTarget = z.object({ id: z.uuid(), version: z.number().int() });

/** the rates now on the site, for previews priced by priceFor */
export async function liveRates(ctx: Ctx): Promise<Rates> {
  const { data } = await ctx.sb.from("shop_settings").select("data").eq("id", 1).maybeSingle();
  return mergeDeep(DEFAULT_RATES, (data?.data as { rates?: unknown } | null)?.rates ?? {}) as Rates;
}

/** the database's refusal as an outcome; the cap's trigger sends its limit in `details` */
export function refusal(error: { code?: string; message?: string; details?: string }): Exclude<Outcome<never>, { ok: true }> {
  if (error.message === "promotion_over_cap") return { ok: false, invalid: W.overCap, vars: { cap: error.details ?? "" } };
  if (error.code === "42501") return { ok: false, invalid: W.denied };
  console.error("promotion", error.message);
  return { ok: false, failed: W.failed };
}

/** every change shows on the shop at once: the public promotions live in the "shop" cache */
export function refreshPromotions(ctx: Ctx) {
  ctx.refresh.tag("shop");
  ctx.refresh.path("/admin/boutique/promotions");
}
