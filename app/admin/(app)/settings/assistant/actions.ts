"use server";
import { revalidatePath } from "next/cache";
import { adminT } from "@/lib/admin/lang-server";
import { type SettingsField, readSettings } from "@/lib/assistant/figures";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

export type CapsState = {
  seq: number; version?: number; ok?: string; error?: string;
  values?: Record<SettingsField, number | undefined>;
  errors?: Partial<Record<SettingsField, string>>;
};

export async function saveAssistantSettings(prev: CapsState, form: FormData): Promise<CapsState> {
  await requireCan("company.manage");
  const t = await adminT();
  const seq = prev.seq + 1;
  const version = Number(form.get("version"));
  const typed = (name: SettingsField) => {
    const raw = String(form.get(name) ?? "").trim();
    return raw && Number.isFinite(Number(raw)) ? Number(raw) : undefined;
  };
  const values = { person: typed("person"), company: typed("company"), month: typed("month"), rate: typed("rate") };
  const parsed = readSettings(form, t);
  if (!parsed.ok) return { seq, values, version, errors: parsed.errors, error: t("Corrigez les champs signalés en rouge.") };

  const sb = await supabaseServer();
  const { data, error } = await sb.from("assistant_settings").update(parsed.value).eq("id", 1).eq("version", version).select("version").maybeSingle();
  if (error) {
    console.error("[settings] save assistant caps", error);
    return { seq, values, version, error: t("Enregistrement impossible. Vérifiez la connexion et réessayez.") };
  }
  if (!data) {
    const { data: now } = await sb.from("assistant_settings").select("updated_by").eq("id", 1).single();
    const { data: who } = now?.updated_by ? await sb.from("profiles").select("full_name").eq("id", now.updated_by).maybeSingle() : { data: null };
    return { seq, values, version, error: t("Modifié entre-temps par {who}. Rechargez la page pour voir sa version avant d'enregistrer.", { who: who?.full_name ?? t("quelqu'un d'autre") }) };
  }
  revalidatePath("/admin/settings/assistant");
  return { seq, values, version: data.version, ok: t("Enregistré. Les limites valent dès la prochaine question.") };
}
