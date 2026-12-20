"use server";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { markReminderSent as markCmd } from "@/lib/admin/commands/reminders/markReminderSent";
import { requireCan } from "@/lib/auth/session";

/** the team sent it on WhatsApp by hand: the ledger keeps it, so neither the job nor the card sends it again */
export async function markReminderSent(form: FormData): Promise<void> {
  await requireCan("sales.write");
  await execute(markCmd, { key: String(form.get("key") ?? ""), subject: String(form.get("subject") ?? "") }, await commandCtx());
}
