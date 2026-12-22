"use server";
import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { advanceOrders as advanceCmd } from "@/lib/admin/commands/production/advance";
import { spoken } from "@/lib/admin/commands/spoken";
import { requireCan } from "@/lib/auth/session";

export type AdvanceResult = { moved: number; failed: { id: string; error: string }[] } | { error: string };

/** the board's ticked cards to their next column, through production.advance (CON-92, CON-331) */
export async function advanceOrders(cards: unknown): Promise<AdvanceResult> {
  await requireCan("sales.write");
  const o = await execute(advanceCmd, { cards }, await commandCtx());
  if (!o.ok) return { error: await spoken(o, fr("Sélection invalide. Rechargez la page.")) };
  const t = await adminT();
  return { moved: o.value.moved, failed: o.value.failed.map((x) => ({ id: x.id, error: t(x.error, x.vars) })) };
}
