"use server";
import { revalidatePath } from "next/cache";
import { adminT } from "@/lib/admin/lang-server";
import { type BillingValues, billingValues, parseBilling } from "@/lib/invoices/settingsForm";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

export type BillingState = { seq: number; values?: BillingValues; version?: number; ok?: string; error?: string; errors?: Record<string, string> };

export async function saveBilling(prev: BillingState, form: FormData): Promise<BillingState> {
  await requireCan("invoices.write");
  const t = await adminT();
  const seq = prev.seq + 1;
  const values = billingValues(form);
  const version = Number(form.get("version"));
  const parsed = parseBilling(form, t);
  if (!parsed.ok) return { seq, values, version, errors: parsed.errors, error: t("Corrigez les champs signalés en rouge.") };

  const sb = await supabaseServer();
  const { data, error } = await sb.from("invoice_settings").update(parsed.value).eq("id", 1).eq("version", version).select("version").maybeSingle();
  if (error) {
    console.error("[settings] save billing", error);
    return { seq, values, version, error: t("Enregistrement impossible. Vérifiez la connexion et réessayez.") };
  }
  if (!data) {
    const { data: now } = await sb.from("invoice_settings").select("updated_by").eq("id", 1).single();
    const { data: who } = now?.updated_by ? await sb.from("profiles").select("full_name").eq("id", now.updated_by).maybeSingle() : { data: null };
    return { seq, values, version, error: t("Modifié entre-temps par {who}. Rechargez la page pour voir sa version avant d'enregistrer.", { who: who?.full_name ?? t("quelqu'un d'autre") }) };
  }
  revalidatePath("/admin/settings/billing");
  return { seq, values, version: data.version, ok: t("Enregistré. Les prochaines factures porteront ces mentions.") };
}
