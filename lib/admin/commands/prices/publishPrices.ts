import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { diffRates } from "@/lib/shop/rateEdit";
import { command } from "../types";
import { type DraftInput, draftFields, draftRates, liveRates, oneDraft, publishRates } from "./rates";

type Input = DraftInput & { expectedVersion: number; note?: string };

/**
 * Puts a draft on the site. `expectedVersion` is the version the draft was made from (the page,
 * or prices.preview): a change in between refuses this one rather than overwriting it. Rung "tap":
 * prices wait for the person's tap (D1). The role and second step are checked again by the database.
 */
export const publishPrices = command<Input, { version: number }>({
  name: "prices.publish",
  cap: "catalogue.write",
  rung: "tap",
  label: { fr: "Mettre de nouveaux tarifs en ligne", en: "Put new rates online" },
  input: draftFields.extend({ expectedVersion: z.number().int(), note: z.string().max(1000).optional() }).refine(oneDraft, { message: "rates or changes, not both" }),
  async run(ctx, input) {
    const live = await liveRates(ctx);
    const d = draftRates(live.rates, input);
    if (!d.ok) return d;
    if (!diffRates(live.rates, d.value).length) return { ok: false, invalid: fr("Aucun prix ne change.") };
    return publishRates(ctx, d.value, input.expectedVersion, input.note?.trim().slice(0, 200) || null, null);
  },
});
