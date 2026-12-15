"use server";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { revalidatePath } from "next/cache";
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

/**
 * Status and assignment. The form sends what it showed; if someone changed
 * either in between, nothing is saved and the page says who.
 */
export async function setStatus(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const x = await load(f.get("id"));
  if (!x) return { seq, error: fr("Cette demande n'existe plus.") };
  const status = String(f.get("status") ?? "") as Status;
  const assigned = String(f.get("assigned_to") ?? "");
  const was = { status: String(f.get("was_status") ?? ""), assigned: String(f.get("was_assigned") ?? "") };
  if (!(status in STATUS)) return { seq, error: fr("Statut inconnu.") };
  if (assigned && !UUID.test(assigned)) return { seq, error: fr("Personne inconnue.") };
  if (x.r.status !== was.status || (x.r.assigned_to ?? "") !== was.assigned) {
    const { data: last } = await x.sb.from("request_events").select("actor, profiles(full_name)")
      .eq("request_id", x.r.id).in("kind", ["status", "assign"]).order("id", { ascending: false }).limit(1).maybeSingle();
    const t = await adminT();
    const who = last?.profiles?.full_name ?? t("quelqu'un d'autre");
    refresh(x.r.number);
    return { seq, error: t("{who} vient de changer cette demande. La page montre maintenant son choix : vérifiez, puis enregistrez à nouveau.", { who }) };

  }
  if (status === x.r.status && (assigned || null) === x.r.assigned_to) return { seq, ok: fr("Rien n'a changé.") };
  let q = x.sb.from("requests").update({ status, assigned_to: assigned || null }).eq("id", x.r.id).eq("status", was.status as Status);
  q = was.assigned ? q.eq("assigned_to", was.assigned) : q.is("assigned_to", null);
  const { data, error } = await q.select("id");
  if (error) return { seq, error: fr("Le changement n'a pas été enregistré. Réessayez.") };
  if (!data?.length) return { seq, error: fr("Quelqu'un vient de changer cette demande. Rechargez la page.") };
  refresh(x.r.number);
  return { seq, ok: fr("Enregistré.") };
}
