"use server";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { localToUtc } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { OUTCOME, STATUS, type Outcome, type Status } from "@/lib/requests/labels";
import { textToHtml } from "@/lib/requests/templates";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";

export type ActState = { seq: number; ok?: string; error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const seqOf = (f: FormData) => Number(f.get("seq") ?? 0) + 1;

/** every action re-reads the request through RLS: the id in the form is never trusted on its own */
async function load(id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("requests").select("id, number, status, assigned_to, clients(email, name)").eq("id", id).maybeSingle();
  return data ? { sb, r: data } : null;
}

const refresh = (number: string) => {
  revalidatePath(`/admin/requests/${number}`);
  revalidatePath("/admin/requests");
  revalidatePath("/admin");
};

/** WhatsApp and e-mail written in the staff's own app: the tap is the reply, logged here */
export async function logReply(id: string, kind: "whatsapp" | "email"): Promise<{ error?: string }> {
  await requireCan("sales.write");
  if (kind !== "whatsapp" && kind !== "email") return { error: fr("Réponse inconnue.") };
  const x = await load(id);
  if (!x) return { error: fr("Cette demande n'existe plus.") };
  const { error } = await x.sb.from("request_events").insert({ request_id: x.r.id, kind });
  if (error) return { error: fr("La réponse n'a pas été notée. Réessayez.") };
  refresh(x.r.number);
  return {};
}

export async function logCall(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const x = await load(f.get("id"));
  if (!x) return { seq, error: fr("Cette demande n'existe plus.") };
  const outcome = String(f.get("outcome") ?? "") as Outcome;
  if (!(outcome in OUTCOME)) return { seq, error: fr("Choisissez comment s'est passé l'appel.") };
  let remind: string | null = null;
  if (outcome === "call_back") {
    const at = localToUtc(String(f.get("remind_at") ?? ""));
    if (!at) return { seq, error: fr("Indiquez quand rappeler.") };
    if (at.getTime() < Date.now() - 60_000) return { seq, error: fr("Le rappel doit être dans le futur.") };
    remind = at.toISOString();
  }
  const { error } = await x.sb.from("request_events").insert({
    request_id: x.r.id, kind: "call", outcome, body: text(f, "note", 4000) || null, remind_at: remind,
  });
  if (error) return { seq, error: fr("L'appel n'a pas été noté. Réessayez.") };
  refresh(x.r.number);
  return { seq, ok: fr("Appel noté.") };
}

export async function sendEmail(_: ActState, f: FormData): Promise<ActState> {
  const me = await requireCan("sales.write");
  const seq = seqOf(f);
  const x = await load(f.get("id"));
  if (!x) return { seq, error: fr("Cette demande n'existe plus.") };
  // the address comes from the client's card, never from the form
  const to = x.r.clients?.email;
  if (!to) return { seq, error: fr("Ce client n'a pas d'e-mail.") };
  const subject = text(f, "subject", 200), body = text(f, "body", 8000);
  if (!subject || !body) return { seq, error: fr("Écrivez un objet et un message.") };
  const sender = emailSender();
  if (!sender) return { seq, error: fr("Les e-mails ne sont pas encore branchés sur ce site.") };
  const log = (row: { ok: boolean; external_id?: string; detail?: Record<string, string> }) =>
    supabaseService().from("integration_events").insert({ service: "email", direction: "out", kind: "reply", ...row });
  try {
    // the client's answer lands in the atelier's usual inbox
    const { email: replyTo } = await getBusiness();
    const { id } = await sender.send({ to, subject, text: body, html: textToHtml(body), replyTo });
    await log({ ok: true, external_id: id, detail: { request: x.r.number, by: me.id } });
  } catch (e) {
    await log({ ok: false, detail: { request: x.r.number, message: String(e).slice(0, 500) } });
    return { seq, error: fr("L'e-mail n'est pas parti. Le détail est dans Réglages, Services externes.") };
  }
  const { error } = await x.sb.from("request_events").insert({ request_id: x.r.id, kind: "email", body: `${subject}\n\n${body}`.slice(0, 4000) });
  if (error) return { seq, error: fr("L'e-mail est parti, mais n'a pas été noté. Ajoutez une note.") };
  refresh(x.r.number);
  const t = await adminT();
  return { seq, ok: t("E-mail envoyé à {to}.", { to }) };

}

export async function addNote(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const x = await load(f.get("id"));
  if (!x) return { seq, error: fr("Cette demande n'existe plus.") };
  const body = text(f, "body", 4000);
  if (!body) return { seq, error: fr("La note est vide.") };
  const { error } = await x.sb.from("request_events").insert({ request_id: x.r.id, kind: "note", body });
  if (error) return { seq, error: fr("La note n'a pas été ajoutée. Réessayez.") };
  refresh(x.r.number);
  return { seq, ok: fr("Note ajoutée.") };
}

const statusField = z.object({ id: z.string().regex(UUID), field: z.literal("status"), value: z.enum(Object.keys(STATUS) as [Status, ...Status[]]) });
const ownerField = z.object({ id: z.string().regex(UUID), field: z.literal("assigned_to"), value: z.union([z.literal(""), z.string().regex(UUID)]) });
const requestField = z.discriminatedUnion("field", [statusField, ownerField]);
export type RequestField = z.infer<typeof requestField>["field"];

/**
 * Status or the person in charge, saved the moment it is picked (spec D7, CON-183). The field
 * shows the change at once and offers Annuler; the database logs who changed what in the history
 * (the requests trigger), so a change made at the same time in another tab is never silent.
 * Errors are said in the person's language: the field shows them as they come.
 */
export async function saveRequestField(id: string, field: RequestField, value: string): Promise<{ ok?: true; error?: string }> {
  await requireCan("sales.write");
  const t = await adminT();
  const input = requestField.safeParse({ id, field, value });
  if (!input.success) return { error: field === "status" ? t("Statut inconnu.") : t("Personne inconnue.") };
  const x = await load(input.data.id);
  if (!x) return { error: t("Cette demande n'existe plus.") };
  const patch = input.data.field === "status" ? { status: input.data.value } : { assigned_to: input.data.value || null };
  const { data, error } = await x.sb.from("requests").update(patch).eq("id", x.r.id).select("id");
  if (error || !data?.length) return { error: t("Le changement n'a pas été enregistré. Réessayez.") };
  refresh(x.r.number);
  return { ok: true };
}
