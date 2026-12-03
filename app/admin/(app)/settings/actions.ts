"use server";
import { updateTag } from "next/cache";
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
  const seq = prev.seq + 1;
  const values = formValues(form);
  const version = Number(form.get("version"));
  const parsed = parseFactsForm(form);
  if (!parsed.ok) return { seq, values, version, errors: parsed.errors, error: "Corrigez les champs signalés en rouge." };

  const sb = await supabaseServer();
  const { data, error } = await sb.from("business_facts").update(parsed.value).eq("id", 1).eq("version", version).select("version").maybeSingle();
  if (error) return { seq, values, version, error: "Enregistrement impossible. Vérifiez la connexion et réessayez." };
  if (!data) {
    const { data: now } = await sb.from("business_facts").select("updated_by").eq("id", 1).single();
    const { data: who } = now?.updated_by ? await sb.from("profiles").select("full_name").eq("id", now.updated_by).maybeSingle() : { data: null };
    return { seq, values, version, error: `Modifié entre-temps par ${who?.full_name ?? "quelqu'un d'autre"}. Rechargez la page pour voir sa version avant d'enregistrer.` };
  }
  // Server Action: expire the cached facts now, so the next visitor sees them
  updateTag("business");
  return { seq, values, version: data.version, ok: "Enregistré. Le site est à jour." };
}
