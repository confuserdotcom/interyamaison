"use server";
import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { bulkPlan } from "@/lib/deliveries/bulk";
import { formatMAD } from "@/lib/money";
import { refusal } from "@/lib/quotes/labels";
import { supabaseServer } from "@/lib/supabase/server";

/** a morning's round at most; past that, the deliveries page is the right tool */
const MAX = 30;

const Ids = z.array(z.string().uuid()).min(1).max(MAX);

export type PlanResult = { planned: number; failed: { id: string; error: string }[] } | { error: string };

/**
 * Plans one van delivery per ticked order, all on the same day and slot (CON-124). Each goes
 * through save_delivery(), the same as an order's own "Prévoir la livraison": the team check,
 * a cancelled order refused, and an order whose mirrors already have a delivery refused rather
 * than planned twice. Only "Prête" orders are planned; one that moved on since the page was read
 * is named in the refusals. Planning sends nothing to the client: the message goes when the van
 * leaves (moveDelivery).
 */
export async function planDeliveries(ids: unknown, plan: unknown): Promise<PlanResult> {
  await requireCan("deliveries.write");
  const list = Ids.safeParse(ids);
  if (!list.success) return { error: fr("Sélection invalide. Rechargez la page.") };
  const p = bulkPlan(plan, todayLocal());
  if ("error" in p) return { error: p.error };

  const sb = await supabaseServer();
  const { data, error } = await sb.from("orders").select("id, number, status").in("id", list.data);
  if (error) return { error: fr("Les commandes n'ont pas pu être lues. Réessayez.") };
  const byId = new Map((data ?? []).map((o) => [o.id as string, o as { id: string; number: string; status: string }]));

  const failed: { id: string; error: string }[] = [];
  let planned = 0;
  for (const id of list.data) {
    const o = byId.get(id);
    if (!o) {
      failed.push({ id, error: fr("Cette commande n'existe plus.") });
      continue;
    }
    if (o.status !== "ready") {
      failed.push({ id, error: fr("Elle n'est plus « Prête ».") });
      continue;
    }
    const { error: e } = await sb.rpc("save_delivery", { p_id: null as unknown as string, p_version: 0, p_order: id, p: p.p });
    if (e) failed.push({ id, error: refusal(e, formatMAD, e.details, await adminT()) });
    else {
      planned++;
      revalidatePath(`/admin/orders/${o.number}`);
    }
  }
  if (planned) {
    revalidatePath("/admin/orders");
    revalidatePath("/admin/deliveries");
    revalidatePath("/admin");
  }
  return { planned, failed };
}
