import { z } from "zod";
import { type PromoForm, parsePromoForm, promoFormShape } from "@/lib/shop/promoAdmin";
import { command } from "../types";
import { promoTarget, refreshPromotions, refusal } from "./shared";
import { PROMO_WORDS } from "./words";

type Input = { form: PromoForm; target: { id: string; version: number } | null };

/**
 * Creates a promotion (it runs from its start date), or changes one. A change names the version
 * the page was opened on: someone else's save in between refuses this one rather than overwriting
 * it. Owner and manager only, checked again by row-level security; the owner's cap is checked by
 * the database. Rung "tap": promotions wait for the person's tap (D1).
 */
export const savePromotion = command<Input, { id: string; version: number }>({
  name: "promotions.save",
  cap: "catalogue.write",
  rung: "tap",
  label: { fr: "Créer ou modifier une promotion", en: "Create or change a promotion" },
  input: z.object({ form: promoFormShape, target: promoTarget.nullable() }) as never,
  async run(ctx, { form, target }) {
    const p = parsePromoForm(form, "fr");
    if (!p.ok) return { ok: false, invalid: Object.values(p.errors)[0] ?? PROMO_WORDS.fr.failed, fields: p.errors };
    if (!target) {
      const { data, error } = await ctx.sb.from("promotions").insert({ ...p.row, active: true }).select("id, version").single();
      if (error || !data) return error ? refusal(error) : { ok: false, failed: PROMO_WORDS.fr.failed };
      refreshPromotions(ctx);
      return { ok: true, value: { id: data.id, version: data.version } };
    }
    const { data, error } = await ctx.sb.from("promotions").update(p.row).eq("id", target.id).eq("version", target.version).select("id, version");
    if (error) return refusal(error);
    if (!data?.length) return { ok: false, conflict: PROMO_WORDS.fr.stale };
    refreshPromotions(ctx);
    return { ok: true, value: { id: data[0].id, version: data[0].version } };
  },
});
