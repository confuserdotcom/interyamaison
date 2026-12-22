"use server";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { addNote as addNoteCmd, logCall as logCallCmd, logReply as logReplyCmd } from "@/lib/admin/commands/requests/events";
import { sendEmail as sendEmailCmd } from "@/lib/admin/commands/requests/sendEmail";
import { setRequestField } from "@/lib/admin/commands/requests/setField";
import { screenMessage } from "@/lib/admin/commands/screen";
import { localToUtc } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";

/*
 * The request page's actions: each reads its form and runs a command from
 * lib/admin/commands/requests (CON-330), the same code the assistant runs.
 */

export type ActState = { seq: number; ok?: string; error?: string };

const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const seqOf = (f: FormData) => Number(f.get("seq") ?? 0) + 1;
const GONE = fr("Cette demande n'existe plus.");

/** WhatsApp and e-mail written in the staff's own app: the tap is the reply, logged here */
export async function logReply(id: string, kind: "whatsapp" | "email"): Promise<{ error?: string }> {
  await requireCan("sales.write");
  const o = await execute(logReplyCmd, { id, kind }, await commandCtx());
  if (o.ok) return {};
  if ("malformed" in o) return { error: o.malformed.some((m) => m.startsWith("kind")) ? fr("Réponse inconnue.") : GONE };
  return { error: screenMessage(o) };
}

export async function logCall(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const outcome = String(f.get("outcome") ?? "");
  // the form gives local Casablanca time; the command takes an instant
  const local = String(f.get("remind_at") ?? "");
  const at = outcome === "call_back" && local ? localToUtc(local) : null;
  const o = await execute(logCallCmd, {
    id: f.get("id"), outcome, note: text(f, "note", 4000) || undefined, remindAt: at?.toISOString(),
  }, await commandCtx());
  if (o.ok) return { seq, ok: fr("Appel noté.") };
  if ("malformed" in o) return { seq, error: o.malformed.some((m) => m.startsWith("outcome")) ? fr("Choisissez comment s'est passé l'appel.") : GONE };
  return { seq, error: screenMessage(o) };
}

export async function sendEmail(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const o = await execute(sendEmailCmd, { id: f.get("id"), subject: text(f, "subject", 200), body: text(f, "body", 8000) }, await commandCtx());
  if (!o.ok) return { seq, error: screenMessage(o, GONE) };
  if (o.value.unlogged) return { seq, error: fr("L'e-mail est parti, mais n'a pas été noté. Ajoutez une note.") };
  const t = await adminT();
  return { seq, ok: t("E-mail envoyé à {to}.", { to: o.value.to }) };
}

export async function addNote(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const o = await execute(addNoteCmd, { id: f.get("id"), body: text(f, "body", 4000) }, await commandCtx());
  return o.ok ? { seq, ok: fr("Note ajoutée.") } : { seq, error: screenMessage(o, GONE) };
}

export type RequestField = "status" | "assigned_to";

/**
 * Status or the person in charge, saved the moment it is picked (spec D7, CON-183). The field shows
 * the change at once and offers Annuler. Errors are said in the person's language: the field shows
 * them as they come.
 */
export async function saveRequestField(id: string, field: RequestField, value: string): Promise<{ ok?: true; error?: string }> {
  await requireCan("sales.write");
  const t = await adminT();
  const input = field === "status" ? { id, status: value } : { id, assignedTo: value || null };
  const o = await execute(setRequestField, input, await commandCtx());
  if (o.ok) return { ok: true };
  if ("malformed" in o) return { error: field === "status" ? t("Statut inconnu.") : t("Personne inconnue.") };
  return { error: t(screenMessage(o)) };
}
