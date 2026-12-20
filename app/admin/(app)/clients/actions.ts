"use server";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { type ClientCard, saveClient as saveCmd, setClientBlocked } from "@/lib/admin/commands/clients/clients";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { screenMessage } from "@/lib/admin/commands/screen";
import { requireCan } from "@/lib/auth/session";

/* The client card's actions, on clients.save and clients.set_blocked (CON-330). */

export type ClientValues = ClientCard;
export type ClientState = { seq: number; version: number; values?: ClientValues; ok?: string; error?: string; errors?: Partial<Record<keyof ClientValues, string>> };

export async function saveClient(prev: ClientState, f: FormData): Promise<ClientState> {
  await requireCan("sales.write");
  const seq = prev.seq + 1;
  const version = Number(f.get("version"));
  const field = (k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
  const values: ClientValues = {
    name: field("name", 120), email: field("email", 160).toLowerCase(), city: field("city", 80),
    kind: f.get("kind") === "pro" ? "pro" : "private", lang: f.get("lang") === "en" ? "en" : "fr", notes: field("notes", 4000),
  };
  const o = await execute(saveCmd, { id: String(f.get("id") ?? ""), version, ...values }, await commandCtx());
  if (o.ok) return { seq, version: o.value.version, values, ok: fr("Fiche enregistrée.") };
  if ("malformed" in o) return { seq, version, values, error: fr("Fiche inconnue.") };
  if ("invalid" in o) return { seq, version, values, errors: o.fields, error: o.invalid };
  // the conflict names who saved; said here in the person's language, with the name filled in
  if ("conflict" in o && o.vars) return { seq, version, values, error: (await adminT())(o.conflict, o.vars) };
  return { seq, version, values, error: screenMessage(o) };
}

/** a blocked client's next requests go straight to "Indésirables" */
export async function setBlocked(id: string, blocked: boolean): Promise<{ error?: string }> {
  await requireCan("sales.write");
  const o = await execute(setClientBlocked, { id, blocked }, await commandCtx());
  if (o.ok) return {};
  return { error: "malformed" in o ? fr("Fiche inconnue.") : screenMessage(o) };
}
