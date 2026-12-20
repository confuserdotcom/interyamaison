import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { DEFAULT_RATES } from "@/lib/shop/pricing";
import { diffRates } from "@/lib/shop/rateEdit";
import { mergeDeep } from "@/lib/shop/settings";
import { command } from "../types";
import { checkedRates, liveRates, publishRates } from "./rates";

/** publishes an old set of rates again, as a new one: the history only grows. Rung "tap" (D1). */
export const restorePrices = command<{ setId: string; expectedVersion: number }, { version: number }>({
  name: "prices.restore",
  cap: "catalogue.write",
  rung: "tap",
  label: { fr: "Remettre en ligne un ancien jeu de tarifs", en: "Put an earlier set of rates back online" },
  input: z.object({ setId: z.uuid(), expectedVersion: z.number().int() }),
  async run(ctx, { setId, expectedVersion }) {
    const { data } = await ctx.sb.from("shop_rate_sets").select("rates").eq("id", setId).maybeSingle();
    if (!data) return { ok: false, invalid: fr("Jeu de prix inconnu.") };
    // an old set may lack a rate added since: fill it from the defaults, then check it like any other
    const c = checkedRates(mergeDeep(DEFAULT_RATES, data.rates));
    if (!c.ok) return { ok: false, invalid: fr("Ce jeu de prix n'est plus valide et ne peut pas être remis en ligne.") };
    if (!diffRates((await liveRates(ctx)).rates, c.value).length) return { ok: false, invalid: fr("Ces prix sont déjà ceux en ligne.") };
    return publishRates(ctx, c.value, expectedVersion, "Retour à un ancien jeu de prix", setId);
  },
});
