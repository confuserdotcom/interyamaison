import { adminT } from "@/lib/admin/lang-server";
import { formatDateTime } from "@/lib/admin/time";
import { type BillingRow, missing, rowValues } from "@/lib/invoices/settingsForm";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert } from "../../../Alert";
import { BillingForm } from "./BillingForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Facturation") };
}

export default async function Billing() {
  await requireCan("invoices.write");
  const sb = await supabaseServer();
  const { data: row, error } = await sb.from("invoice_settings").select("*").eq("id", 1).single();
  // before the invoices migration reaches this database, say so rather than crash
  if (error || !row) return <Alert kind="bad">La facturation n&apos;est pas encore prête sur ce site. Réessayez plus tard.</Alert>;
  const { data: who } = row.updated_by ? await sb.from("profiles").select("full_name").eq("id", row.updated_by).maybeSingle() : { data: null };
  const last = row.updated_by ? `Dernière modification le ${formatDateTime(row.updated_at)} par ${who?.full_name ?? "un ancien membre"}.` : null;
  return <BillingForm initial={rowValues(row as BillingRow)} version={row.version} last={last} missing={missing(row as BillingRow)} />;
}
