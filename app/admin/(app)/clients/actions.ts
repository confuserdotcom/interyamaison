"use server";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";

import { revalidatePath } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

export type ClientValues = { name: string; email: string; city: string; kind: "private" | "pro"; lang: "fr" | "en"; notes: string };
export type ClientState = { seq: number; version: number; values?: ClientValues; ok?: string; error?: string; errors?: Partial<Record<keyof ClientValues, string>> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function saveClient(prev: ClientState, f: FormData): Promise<ClientState> {
  await requireCan("sales.write");
  const seq = prev.seq + 1;
  const id = String(f.get("id") ?? "");
  const version = Number(f.get("version"));
  const field = (k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
  const values: ClientValues = {
    name: field("name", 120), email: field("email", 160).toLowerCase(), city: field("city", 80),
    kind: f.get("kind") === "pro" ? "pro" : "private", lang: f.get("lang") === "en" ? "en" : "fr", notes: field("notes", 4000),
  };
  if (!UUID.test(id) || !Number.isInteger(version)) return { seq, version, values, error: fr("Fiche inconnue.") };
  const errors: ClientState["errors"] = {};
  if (!values.name) errors.name = fr("Indiquez un nom.");
  if (values.email && !EMAIL.test(values.email)) errors.email = fr("Cette adresse ne semble pas complète.");
  if (Object.keys(errors).length) return { seq, version, values, errors, error: fr("Corrigez les champs en rouge.") };

  const sb = await supabaseServer();
  const { data: cur } = await sb.from("clients").select("phone, email").eq("id", id).maybeSingle();
  if (!cur) return { seq, version, values, error: fr("Fiche inconnue.") };
  // a card always keeps a way to reach the client
  if (!cur.phone && !values.email) return { seq, version, values, errors: { email: fr("Ce client n'a pas de téléphone : gardez son e-mail.") }, error: fr("Corrigez les champs en rouge.") };
  const { data, error } = await sb.from("clients")
    .update({ ...values, email: values.email || null, city: values.city || null, notes: values.notes || null })
    .eq("id", id).eq("version", version).select("version, updated_by").maybeSingle();
  if (error) return { seq, version, values, error: fr("La fiche n'a pas été enregistrée. Réessayez.") };
  if (!data) {
    const { data: now } = await sb.from("clients").select("updated_by").eq("id", id).maybeSingle();
    const { data: p } = now?.updated_by ? await sb.from("profiles").select("full_name").eq("id", now.updated_by).maybeSingle() : { data: null };
    const t = await adminT();
    return { seq, version, values, error: t("{who} a modifié cette fiche entre-temps. Rechargez la page pour voir ses changements ; vos saisies sont gardées ici.", { who: p?.full_name ?? t("Quelqu'un") }) };
  }
  revalidatePath(`/admin/clients/${id}`);
  revalidatePath("/admin/clients");
  return { seq, version: data.version, values, ok: fr("Fiche enregistrée.") };
}

/** a blocked client's next requests go straight to "Indésirables" */
export async function setBlocked(id: string, blocked: boolean): Promise<{ error?: string }> {
  await requireCan("sales.write");
  if (!UUID.test(id) || typeof blocked !== "boolean") return { error: fr("Fiche inconnue.") };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("clients").update({ blocked }).eq("id", id).select("id");
  if (error || !data?.length) return { error: fr("Le changement n'a pas été enregistré. Réessayez.") };
  revalidatePath(`/admin/clients/${id}`);
  return {};
}
