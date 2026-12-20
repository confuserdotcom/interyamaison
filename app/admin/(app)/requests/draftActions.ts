"use server";
import { fr } from "@/lib/admin/i18n/core";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { type Draft, draftReply as draftReplyCmd } from "@/lib/admin/commands/requests/draftReply";
import { screenMessage } from "@/lib/admin/commands/screen";
import { requireCan } from "@/lib/auth/session";

export type { Draft };

/** a first version of the reply, for the team to read and change before sending (requests.draft_reply) */
export async function draftReply(id: string): Promise<Draft | { error: string }> {
  await requireCan("sales.write");
  const o = await execute(draftReplyCmd, { id }, await commandCtx());
  return o.ok ? o.value : { error: screenMessage(o, fr("Demande inconnue.")) };
}
