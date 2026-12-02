import { formatDateTime } from "@/lib/admin/time";
import { type BillingRow, missing, rowValues } from "@/lib/invoices/settingsForm";
import { requireManager } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { BillingForm } from "./BillingForm";

export const metadata = { title: "Facturation" };

export default async function Billing() {
  await requireManager();
  const sb = await supabaseServer();
  const { data: row, error } = await sb.from("invoice_settings").select("*").eq("id", 1).single();
  if (error || !row) throw new Error("invoice_settings row 1 is missing");
  const { data: who } = row.updated_by ? await sb.from("profiles").select("full_name").eq("id", row.updated_by).maybeSingle() : { data: null };
  const last = row.updated_by ? `Dernière modification le ${formatDateTime(row.updated_at)} par ${who?.full_name ?? "un ancien membre"}.` : null;
  return <BillingForm initial={rowValues(row as BillingRow)} version={row.version} last={last} missing={missing(row as BillingRow)} />;
}
