"use server";
import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { planDeliveries as planCmd } from "@/lib/admin/commands/orders/planDeliveries";
import { spoken } from "@/lib/admin/commands/spoken";
import { requireCan } from "@/lib/auth/session";

export type PlanResult = { planned: number; failed: { id: string; error: string }[] } | { error: string };

/**
 * Plans one van delivery per ticked order, all on the same day and slot (CON-124), through
 * orders.plan_deliveries. Each refusal comes back in the person's language.
 */
export async function planDeliveries(ids: unknown, plan: unknown): Promise<PlanResult> {
  await requireCan("deliveries.write");
  const p = plan && typeof plan === "object" ? (plan as Record<string, unknown>) : {};
  const o = await execute(planCmd, { ids, plannedOn: String(p.planned_on ?? "").trim(), slot: String(p.slot ?? "").trim() || undefined }, await commandCtx());
  if (!o.ok) return { error: "malformed" in o && o.malformed.some((m) => m.startsWith("ids")) ? fr("Sélection invalide. Rechargez la page.") : await spoken(o) };
  const t = await adminT();
  return { planned: o.value.planned, failed: o.value.failed.map((x) => ({ id: x.id, error: t(x.error, x.vars) })) };
}
