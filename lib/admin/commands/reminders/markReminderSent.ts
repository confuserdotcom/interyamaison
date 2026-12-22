import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { REMINDER_KEYS, type ReminderKey } from "@/lib/automations/reminders";
import { command } from "../types";

/**
 * A reminder the team sent on WhatsApp by hand: the ledger keeps it, so neither the job nor the
 * card sends it again. Rung "undo": it records what the team did.
 */
export const markReminderSent = command<{ key: ReminderKey; subject: string }, { key: ReminderKey }>({
  name: "reminders.mark_sent",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Noter un rappel envoyé à la main", en: "Record a reminder sent by hand" },
  input: z.object({ key: z.enum(REMINDER_KEYS as [ReminderKey, ...ReminderKey[]]), subject: z.string().min(1).max(80) }),
  async run(ctx, { key, subject }) {
    const { error } = await ctx.sb.rpc("reminder_sent_by_hand", { p_key: key, p_subject: subject });
    if (error) return { ok: false, failed: fr("Le changement n'a pas été enregistré. Réessayez.") };
    ctx.refresh.path("/admin");
    return { ok: true, value: { key } };
  },
});
