import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { todayLocal } from "@/lib/admin/time";
import { bulkPlan } from "@/lib/deliveries/bulk";
import { said } from "../said";
import { formatMAD } from "@/lib/money";
import { refusal } from "@/lib/quotes/labels";
import { command } from "../types";

/** a morning's round at most; past that, the deliveries page is the right tool */
const MAX = 30;

type Failed = { id: string; error: string; vars?: Record<string, string | number> };

/**
 * One van delivery per order, all on the same day and slot (CON-124), through save_delivery() as an
 * order's own "Prévoir la livraison". Only "Prête" orders are planned; the others are named in
 * `failed`, each with its reason. Planning sends nothing to the client: the message goes when the
 * van leaves. Rung "undo": a planned delivery can be changed or cancelled on its page.
 */
export const planDeliveries = command<{ ids: string[]; plannedOn: string; slot?: string }, { planned: number; failed: Failed[] }>({
  name: "orders.plan_deliveries",
  cap: "deliveries.write",
  rung: "undo",
  label: { fr: "Prévoir la livraison de plusieurs commandes prêtes", en: "Plan delivery for several ready orders" },
  input: z.object({ ids: z.array(z.uuid()).min(1).max(MAX), plannedOn: z.string().max(10), slot: z.string().max(20).optional() }),
  async run(ctx, { ids, plannedOn, slot }) {
    const p = bulkPlan({ planned_on: plannedOn, slot: slot ?? "" }, todayLocal());
    if ("error" in p) return { ok: false, invalid: p.error, fields: { plannedOn: p.error } };
    const { data, error } = await ctx.sb.from("orders").select("id, number, status").in("id", ids);
    if (error) return { ok: false, failed: fr("Les commandes n'ont pas pu être lues. Réessayez.") };
    const byId = new Map((data ?? []).map((o) => [o.id, o]));
    const failed: Failed[] = [];
    let planned = 0;
    for (const id of ids) {
      const o = byId.get(id);
      if (!o) { failed.push({ id, error: fr("Cette commande n'existe plus.") }); continue; }
      if (o.status !== "ready") { failed.push({ id, error: fr("Elle n'est plus « Prête ».") }); continue; }
      const { error: e } = await ctx.sb.rpc("save_delivery", { p_id: null as unknown as string, p_version: 0, p_order: id, p: p.p });
      if (e) {
        const r = said((t) => refusal(e, formatMAD, e.details, t));
        failed.push({ id, error: r.text, vars: r.vars });
      } else {
        planned++;
        ctx.refresh.path(`/admin/orders/${o.number}`);
      }
    }
    if (planned) {
      ctx.refresh.path("/admin/orders");
      ctx.refresh.path("/admin/deliveries");
      ctx.refresh.path("/admin");
    }
    return { ok: true, value: { planned, failed } };
  },
});
