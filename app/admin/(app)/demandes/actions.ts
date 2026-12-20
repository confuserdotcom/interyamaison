"use server";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { markLead as markLeadCmd } from "@/lib/admin/commands/leads/markLead";
import { requireCan } from "@/lib/auth/session";

/** the inbox's "Traité" button (leads.mark_handled); the list shows the result, so nothing comes back */
export async function markLead(form: FormData) {
  await requireCan("sales.write");
  await execute(markLeadCmd, { id: String(form.get("id") ?? ""), handled: form.get("handled") === "1" }, await commandCtx());
}
