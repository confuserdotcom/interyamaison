"use server";
import { fr } from "@/lib/admin/i18n/core";
import { redirect } from "next/navigation";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { enterRequest as enterRequestCmd } from "@/lib/admin/commands/requests/enterRequest";
import { screenMessage } from "@/lib/admin/commands/screen";
import { requireCan } from "@/lib/auth/session";
import { type EnterField, type EnterValues, readEnter } from "@/lib/requests/enter";

export type EnterState = { seq: number; values?: EnterValues; error?: string; errors?: Partial<Record<EnterField, string>> };

/**
 * Writes down a request for a client who phones or walks in (CON-313), through requests.enter.
 * The form's values come back with any error, so nothing typed is lost.
 */
export async function enterRequest(prev: EnterState, f: FormData): Promise<EnterState> {
  await requireCan("sales.write");
  const seq = prev.seq + 1;
  const values = readEnter((k) => f.get(k));
  const o = await execute(enterRequestCmd, values, await commandCtx());
  if (!o.ok) {
    if ("invalid" in o) return { seq, values, errors: o.fields, error: o.invalid };
    return { seq, values, error: "malformed" in o ? fr("La demande n'a pas été enregistrée. Réessayez.") : screenMessage(o) };
  }
  redirect(`/admin/requests/${o.value.number}`);
}
