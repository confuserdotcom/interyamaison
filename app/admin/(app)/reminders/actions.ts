"use server";
import { revalidatePath } from "next/cache";
import { REMINDER_KEYS, type ReminderKey } from "@/lib/automations/reminders";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

/** the team sent it on WhatsApp by hand: the ledger keeps it, so neither the job nor the card sends it again */
export async function markReminderSent(form: FormData): Promise<void> {
  await requireCan("sales.write");
  const key = String(form.get("key") ?? ""), subject = String(form.get("subject") ?? "");
  if (!(REMINDER_KEYS as string[]).includes(key) || !subject || subject.length > 80) return;
  const sb = await supabaseServer();
  await sb.rpc("reminder_sent_by_hand", { p_key: key as ReminderKey, p_subject: subject });
  revalidatePath("/admin");
}
