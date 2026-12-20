import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { command } from "../types";

/** puts a product on the site or takes it off (CON-75). Rung "tap": publishing waits for a tap (D1). */
export const setProductOnline = command<{ id: string; active: boolean }, { id: string; active: boolean }>({
  name: "catalogue.set_online",
  cap: "catalogue.write",
  rung: "tap",
  label: { fr: "Mettre un produit en ligne ou le retirer", en: "Put a product online or take it off" },
  input: z.object({ id: z.uuid(), active: z.boolean() }),
  async run(ctx, { id, active }) {
    const { data, error } = await ctx.sb.from("products").update({ active }).eq("id", id).select("id");
    if (error) { console.error("setOnline", error.message); return { ok: false, failed: fr("Modification impossible. Réessayez.") }; }
    if (!data?.length) return { ok: false, conflict: fr("Produit introuvable. Rechargez la page.") };
    ctx.refresh.tag("shop");
    ctx.refresh.path("/admin/produits");
    return { ok: true, value: { id, active } };
  },
});
