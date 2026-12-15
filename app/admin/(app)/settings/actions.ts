"use server";
import { updateTag } from "next/cache";
import { adminT } from "@/lib/admin/lang-server";
import { type FactsValues, formValues, parseFactsForm } from "@/lib/admin/factsForm";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

export type FactsState = {
  /** bumps on every answer, so the form is rebuilt from `values` (React clears forms after an action) */
  seq: number;
  values?: FactsValues;
  version?: number;
  ok?: string;
  error?: string;
  errors?: Record<string, string>;
};

export async function saveFacts(prev: FactsState, form: FormData): Promise<FactsState> {
  await requireCan("company.manage");
  const t = await adminT();
  const seq = prev.seq + 1;
  const values = formValues(form);
  const version = Number(form.get("version"));
  const parsed = parseFactsForm(form, t);
  if (!parsed.ok) return { seq, values, version, errors: parsed.errors, error: t("Corrigez les champs signalés en rouge.") };

  const sb = await supabaseServer();
  const { data, error } = await sb.from("business_facts").update(parsed.value).eq("id", 1).eq("version", version).select("version").maybeSingle();
  if (error) {
    console.error("[settings] save facts", error);
    return { seq, values, version, error: t("Enregistrement impossible. Vérifiez la connexion et réessayez.") };
  }
  if (!data) {
    const { data: now } = await sb.from("business_facts").select("updated_by").eq("id", 1).single();
    const { data: who } = now?.updated_by ? await sb.from("profiles").select("full_name").eq("id", now.updated_by).maybeSingle() : { data: null };
    return { seq, values, version, error: t("Modifié entre-temps par {who}. Rechargez la page pour voir sa version avant d'enregistrer.", { who: who?.full_name ?? t("quelqu'un d'autre") }) };
  }
  // Server Action: expire the cached facts now, so the next visitor sees them
  updateTag("business");
  return { seq, values, version: data.version, ok: t("Enregistré. Le site est à jour.") };
}
