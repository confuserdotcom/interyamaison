import { getProducts } from "@/lib/shop/data";
import { type Preview, type PromoForm, parsePromoForm, previewPromo, promoFormShape } from "@/lib/shop/promoAdmin";
import { command } from "../types";
import { liveRates } from "./shared";

/** what a promotion would do if it ran now, every covered product priced by priceFor. Changes nothing. */
export const previewPromotion = command<PromoForm, Preview>({
  name: "promotions.preview",
  cap: "catalogue.write",
  rung: "read",
  label: { fr: "Voir l'effet d'une promotion sur les prix", en: "See what a promotion does to prices" },
  input: promoFormShape as never,
  async run(ctx, form) {
    const p = parsePromoForm(form, "fr");
    if (!p.ok) return { ok: false, invalid: Object.values(p.errors)[0] ?? "", fields: p.errors };
    const r = p.row;
    const [products, rates] = await Promise.all([getProducts(), liveRates(ctx)]);
    return {
      ok: true,
      value: previewPromo(
        { id: "preview", name: r.name, scope: r.scope, categories: r.categories, products: r.products, kind: r.kind, value: r.value, startsAt: r.starts_at, endsAt: r.ends_at, code: r.code, active: true },
        products, rates,
      ),
    };
  },
});
