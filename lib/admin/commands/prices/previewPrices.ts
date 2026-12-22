import { type RateChange, diffRates } from "@/lib/shop/rateEdit";
import { type ExampleResult, priceExamples } from "@/lib/shop/rateExamples";
import { command } from "../types";
import { type DraftInput, draftInput, draftRates, liveRates } from "./rates";

/**
 * The example pieces priced before (what is live) and after (the draft), by priceFor on the
 * server, never by a formula in the form; the rates that would change; and the version to publish
 * against. Changes nothing.
 */
export const previewPrices = command<DraftInput, { examples: ExampleResult[]; changes: RateChange[]; version: number }>({
  name: "prices.preview",
  cap: "catalogue.write",
  rung: "read",
  label: { fr: "Voir l'effet de nouveaux tarifs sur des pièces d'exemple", en: "See what new rates do to example pieces" },
  input: draftInput,
  async run(ctx, input) {
    const live = await liveRates(ctx);
    const d = draftRates(live.rates, input);
    if (!d.ok) return d;
    return { ok: true, value: { examples: priceExamples(live.rates, d.value), changes: diffRates(live.rates, d.value), version: live.version } };
  },
});
