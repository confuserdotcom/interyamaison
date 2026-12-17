"use server";
import { fr } from "@/lib/admin/i18n/core";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireCan } from "@/lib/auth/session";
import { uploadLink } from "@/lib/server/privileged/workFiles";
import { supabaseServer } from "@/lib/supabase/server";
import { parseMeasures, parseVisit, visitRefusal } from "@/lib/visits/plan";
import { sendVisitEmail } from "@/lib/visits/send";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** every page that shows this visit */
async function refresh(id: string) {
  const sb = await supabaseServer();
  const { data } = await sb.from("appointment_list").select("client_id, request_number").eq("id", id).maybeSingle();
  if (data?.request_number) revalidatePath(`/admin/requests/${data.request_number}`);
  if (data?.client_id) revalidatePath(`/admin/clients/${data.client_id}`);
  revalidatePath("/admin/calendar");
  revalidatePath("/admin");
}

export type VisitState = { seq: number; ok?: string; error?: string };

/** book a measure visit or a showroom appointment, or change one still to come */
export async function saveVisit(_: VisitState, f: FormData): Promise<VisitState> {
  await requireCan("sales.write");
  const seq = Number(f.get("seq") ?? 0) + 1;
  const id = String(f.get("id") ?? "");
  if (id && !UUID.test(id)) return { seq, error: fr("Ce rendez-vous n'existe plus.") };
  const r = parseVisit((k) => f.get(k), !id);
  if ("error" in r) return { seq, error: r.error };
  const sb = await supabaseServer();
  let before: string | null = null;
  if (id) {
    const { data } = await sb.from("appointments").select("starts_at").eq("id", id).maybeSingle();
    before = data?.starts_at ?? null;
  }
  const { data, error } = await sb.rpc("save_appointment", { p_id: (id || null) as string, p_version: Number(f.get("version") ?? 0), p: r.p as never });
  if (error || !data) return { seq, error: visitRefusal(error, error?.details) };
  const saved = data as string;
  await refresh(saved);
  // the client hears of a new booking or a new time; a new note isn't news
  const moved = !!id && !!before && new Date(before).getTime() !== new Date(r.p.starts_at).getTime();
  if (!id || moved) after(() => sendVisitEmail(saved, moved));
  return { seq, ok: id ? fr("Rendez-vous modifié.") : fr("Rendez-vous noté.") };
}

/** it happened (with what was seen and the sizes), the client wasn't there, or it's called off */
export async function stepVisit(
  id: string, version: number, to: "done" | "missed" | "cancelled",
  p: { report?: string; measures?: { label: string; w: string; h: string; note: string }[] } = {},
): Promise<{ error?: string }> {
  await requireCan("sales.write");
  if (typeof id !== "string" || !UUID.test(id) || !["done", "missed", "cancelled"].includes(to) || !Number.isInteger(version)) return { error: fr("Ce rendez-vous n'existe plus.") };
  let measures: unknown = null;
  if (to === "done" && Array.isArray(p.measures)) {
    const rows = p.measures.slice(0, 40).map((m) => ({ label: String(m?.label ?? ""), w: String(m?.w ?? ""), h: String(m?.h ?? ""), note: String(m?.note ?? "") }));
    const m = parseMeasures(rows);
    if ("error" in m) return { error: m.error };
    measures = m.measures;
  }
  const report = typeof p.report === "string" ? p.report.trim().slice(0, 2000) : "";
  const sb = await supabaseServer();
  const { error } = await sb.rpc("appointment_step", { p_id: id, p_version: version, p_to: to, p: { report, measures } as never });
  if (error) return { error: visitRefusal(error, error.details) };
  await refresh(id);
  return {};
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
