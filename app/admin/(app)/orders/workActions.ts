"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireCan } from "@/lib/auth/session";
import { formatMAD } from "@/lib/money";
import { parseSteps } from "@/lib/production/steps";
import { refusal } from "@/lib/quotes/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { sendStageUpdate } from "@/lib/track/send";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const refresh = (number: string) => {
  revalidatePath(`/admin/orders/${number}`);
  revalidatePath("/admin/orders");
  revalidatePath("/admin/production");
  revalidatePath("/admin");
};

/** tick or untick a workshop step; the order may move on by itself, and the client hears of it */
export async function tickStep(step: string, done: boolean): Promise<{ error?: string; moved?: string }> {
  await requireCan("production.work");
  if (typeof step !== "string" || !UUID.test(step) || typeof done !== "boolean") return { error: fr("Cette étape n'existe plus.") };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("tick_step", { p_step: step, p_done: done });
  if (error || !data) return { error: refusal(error, formatMAD) };
  const r = data as { number: string; from: string; to: string };
  refresh(r.number);
  if (r.from !== r.to) {
    after(() => sendStageUpdate(r.number, r.to));
    return { moved: r.to };
  }
  return {};
}

export type StepsState = { seq: number; ok?: string; error?: string };

/** which steps a mirror goes through: added ones appear, untouched ones not wanted go */
export async function setItemSteps(_: StepsState, f: FormData): Promise<StepsState> {
  await requireCan("production.work");
  const seq = Number(f.get("seq") ?? 0) + 1;
  const item = f.get("item"), number = String(f.get("number") ?? "");
  if (typeof item !== "string" || !UUID.test(item) || !/^C-\d{4}-\d{4,}$/.test(number)) return { seq, error: fr("Ce miroir n'existe plus.") };
  const steps = parseSteps(f.getAll("steps"));
  if (!steps) return { seq, error: refusal({ message: "no_steps" }, formatMAD) };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("set_item_steps", { p_item: item, p_steps: steps });
  if (error) return { seq, error: refusal(error, formatMAD) };
  refresh(number);
  return { seq, ok: fr("Étapes enregistrées.") };
}
