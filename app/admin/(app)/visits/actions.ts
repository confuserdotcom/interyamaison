"use server";
import { fr } from "@/lib/admin/i18n/core";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { uploadLink } from "@/lib/server/privileged/workFiles";
import { supabaseServer } from "@/lib/supabase/server";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { screenMessage } from "@/lib/admin/commands/screen";
import { saveVisit as saveCmd, stepVisit as stepCmd } from "@/lib/admin/commands/visits/visits";
import { visitRefusal } from "@/lib/visits/plan";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type VisitState = { seq: number; ok?: string; error?: string };

/** book a measure visit or a showroom appointment, or change one still to come (visits.save) */
export async function saveVisit(_: VisitState, f: FormData): Promise<VisitState> {
  await requireCan("sales.write");
  const seq = Number(f.get("seq") ?? 0) + 1;
  const id = String(f.get("id") ?? "");
  const opt = (k: string) => { const v = f.get(k); return typeof v === "string" && v.trim() ? v : undefined; };
  const kind = opt("kind");
  const o = await execute(saveCmd, {
    id: id || undefined, version: Number(f.get("version") ?? 0),
    kind: kind === "measure" || kind === "showroom" ? kind : undefined,
    request: opt("request"), client: opt("client"),
    day: String(f.get("day") ?? ""), time: String(f.get("time") ?? ""), minutes: Number(f.get("minutes") ?? 0),
    staff: opt("staff"), address: opt("address"), city: opt("city"), note: opt("note"),
  }, await commandCtx());
  if (o.ok) return { seq, ok: id ? fr("Rendez-vous modifié.") : fr("Rendez-vous noté.") };
  if ("malformed" in o) return { seq, error: o.malformed.some((m) => /^(request|client)/.test(m)) ? fr("Ce client n'existe plus.") : fr("Ce rendez-vous n'existe plus.") };
  return { seq, error: screenMessage(o) };
}

/** it happened (with what was seen and the sizes), the client wasn't there, or it's called off (visits.step) */
export async function stepVisit(
  id: string, version: number, to: "done" | "missed" | "cancelled",
  p: { report?: string; measures?: { label: string; w: string; h: string; note: string }[] } = {},
): Promise<{ error?: string }> {
  await requireCan("sales.write");
  const measures = Array.isArray(p.measures)
    ? p.measures.slice(0, 40).map((m) => ({ label: String(m?.label ?? "").slice(0, 80), w: String(m?.w ?? "").slice(0, 20), h: String(m?.h ?? "").slice(0, 20), note: String(m?.note ?? "").slice(0, 300) }))
    : undefined;
  const o = await execute(stepCmd, { id, version, to, report: typeof p.report === "string" ? p.report.slice(0, 2000) : undefined, measures }, await commandCtx());
  return o.ok ? {} : { error: screenMessage(o, fr("Ce rendez-vous n'existe plus.")) };
}

/*
 * Adding a photo of the wall takes a file, so it stays a screen action (as the catalogue's
 * uploadProductPhoto): the assistant does not upload files.
 */

/** every page that shows this visit */
async function refresh(id: string) {
  const sb = await supabaseServer();
  const { data } = await sb.from("appointment_list").select("client_id, request_number").eq("id", id).maybeSingle();
  if (data?.request_number) revalidatePath(`/admin/requests/${data.request_number}`);
  if (data?.client_id) revalidatePath(`/admin/clients/${data.client_id}`);
  revalidatePath("/admin/calendar");
  revalidatePath("/admin");
}

/** a one-time upload link for a photo of the wall */
export async function startVisitUpload(id: string): Promise<{ error?: string; url?: string; path?: string }> {
  await requireCan("sales.write");
  if (typeof id !== "string" || !UUID.test(id)) return { error: fr("Ce rendez-vous n'existe plus.") };
  const sb = await supabaseServer();
  const { data } = await sb.from("appointments").select("id, status").eq("id", id).maybeSingle();
  if (!data) return { error: fr("Ce rendez-vous n'existe plus.") };
  if (data.status === "cancelled") return { error: visitRefusal({ message: "appointment_closed" }) };
  const path = `visits/${data.id}/${randomUUID()}.jpg`;
  const link = await uploadLink(path);
  if (!link) return { error: fr("L'envoi n'est pas disponible pour le moment. Réessayez plus tard.") };
  return { url: link.url, path };
}

/** the uploaded photo joins the visit */
export async function saveVisitPhoto(id: string, path: string): Promise<{ error?: string }> {
  await requireCan("sales.write");
  if (typeof id !== "string" || !UUID.test(id)) return { error: fr("Ce rendez-vous n'existe plus.") };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("add_appointment_photo", { p_appointment: id, p_path: String(path ?? "") });
  if (error) return { error: error.message === "bad_photo" ? fr("La photo n'est pas arrivée. Réessayez.") : visitRefusal(error) };
  await refresh(id);
  return {};
}
