import { z } from "zod";
import { command } from "../types";
import { PROMO_WORDS } from "./words";

const W = PROMO_WORDS.fr;
type Input = { maxPercent: number; maxAmount: number; version: number };

/**
 * The owner's cap on promotions (ADR 0006): company.manage is the owner's alone, with the second
 * step; the database checks it again. Rung "tap" (D1).
 */
export const setPromotionCap = command<Input, { version: number }>({
  name: "promotions.set_cap",
  cap: "company.manage",
  rung: "tap",
  label: { fr: "Changer le plafond des promotions", en: "Change the promotions cap" },
  input: z.object({ maxPercent: z.number(), maxAmount: z.number(), version: z.number().int() }),
  async run(ctx, { maxPercent, maxAmount, version }) {
    if (!(Number.isFinite(maxPercent) && maxPercent >= 1 && maxPercent <= 90 && Number.isFinite(maxAmount) && maxAmount > 0 && maxAmount < 100_000_000)) {
      return { ok: false, invalid: W.capBad };
    }
    const { data, error } = await ctx.sb.from("promotion_limits")
      .update({ max_percent: Math.round(maxPercent * 100) / 100, max_amount: Math.round(maxAmount * 100) / 100 })
      .eq("id", 1).eq("version", version).select("version");
    if (error) {
      if (error.code === "42501") return { ok: false, invalid: W.capDenied };
      console.error("setPromotionCap", error.message);
      return { ok: false, failed: W.capFailed };
    }
    if (!data?.length) return { ok: false, conflict: W.capStale };
    ctx.refresh.path("/admin/boutique/promotions");
    return { ok: true, value: { version: data[0].version } };
  },
});
