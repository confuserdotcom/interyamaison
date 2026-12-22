"use server";
import { fr } from "@/lib/admin/i18n/core";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { setItemSteps as setStepsCmd, tickStep as tickCmd } from "@/lib/admin/commands/orders/workshop";
import { screenMessage } from "@/lib/admin/commands/screen";
import { requireCan } from "@/lib/auth/session";
import { parseSteps } from "@/lib/production/steps";

/* The workshop's step boxes, on orders.tick_step and orders.set_item_steps (CON-330). */

/** tick or untick a workshop step; the order may move on by itself, and the client hears of it */
export async function tickStep(step: string, done: boolean): Promise<{ error?: string; moved?: string }> {
  await requireCan("production.work");
  const o = await execute(tickCmd, { step, done }, await commandCtx());
  if (!o.ok) return { error: screenMessage(o, fr("Cette étape n'existe plus.")) };
  return o.value.moved ? { moved: o.value.moved } : {};
}

export type StepsState = { seq: number; ok?: string; error?: string };

/** which steps a mirror goes through: added ones appear, untouched ones not wanted go */
export async function setItemSteps(_: StepsState, f: FormData): Promise<StepsState> {
  await requireCan("production.work");
  const seq = Number(f.get("seq") ?? 0) + 1;
  // the form's boxes, kept to the known steps; none left is the command's "keep at least one"
  const steps = parseSteps(f.getAll("steps")) ?? [];
  const o = await execute(setStepsCmd, { item: f.get("item"), number: String(f.get("number") ?? ""), steps }, await commandCtx());
  return o.ok ? { seq, ok: fr("Étapes enregistrées.") } : { seq, error: screenMessage(o, fr("Ce miroir n'existe plus.")) };
}
