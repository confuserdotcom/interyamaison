import { z } from "zod";
import { command } from "../types";
import { refreshPromotions, refusal } from "./shared";
import { PROMO_WORDS } from "./words";

type Input = { id: string; version: number; active: boolean };

/** switches a promotion on or off; off is how one ends early (rows are never deleted). Rung "tap" (D1). */
export const setPromotionActive = command<Input, { id: string; version: number }>({
  name: "promotions.set_active",
  cap: "catalogue.write",
  rung: "tap",
  label: { fr: "Activer ou arrêter une promotion", en: "Switch a promotion on or off" },
  input: z.object({ id: z.uuid(), version: z.number().int(), active: z.boolean() }),
  async run(ctx, { id, version, active }) {
    const { data, error } = await ctx.sb.from("promotions").update({ active }).eq("id", id).eq("version", version).select("id, version");
    if (error) return refusal(error);
    if (!data?.length) return { ok: false, conflict: PROMO_WORDS.fr.stale };
    refreshPromotions(ctx);
    return { ok: true, value: { id: data[0].id, version: data[0].version } };
  },
});
