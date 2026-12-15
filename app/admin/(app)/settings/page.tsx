import { adminT } from "@/lib/admin/lang-server";
import { formatPhone } from "@/lib/admin/phone";
import { formatDateTime } from "@/lib/admin/time";
import type { FactsValues } from "@/lib/admin/factsForm";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { FactsForm } from "./FactsForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Réglages") };
}

export default async function Settings() {
  const t = await adminT();
  await requireCan("automations", "users.manage", "company.manage");
  const sb = await supabaseServer();
  const { data: row, error } = await sb.from("business_facts").select("*").eq("id", 1).single();
  if (error || !row) throw new Error("business_facts row 1 is missing");
  const { data: who } = row.updated_by ? await sb.from("profiles").select("full_name").eq("id", row.updated_by).maybeSingle() : { data: null };

  const values: FactsValues = {
    name: row.name, email: row.email,
    whatsapp: row.whatsapp ? formatPhone(`+${row.whatsapp}`) : "",
    phones: row.phones.map(formatPhone).join("\n"),
    street: row.street ?? "", city: row.city, plus_code: row.plus_code ?? "",
    lat: row.lat?.toString() ?? "", lng: row.lng?.toString() ?? "",
    maps_url: row.maps_url ?? "", facebook: row.facebook ?? "", instagram: row.instagram ?? "", tiktok: row.tiktok ?? "",
    week: JSON.stringify(row.week),
  };
  const last = row.updated_by ? t("Dernière modification le {date} par {who}.", { date: formatDateTime(row.updated_at), who: who?.full_name ?? t("un ancien membre") }) : null;
  return <FactsForm initial={values} version={row.version} last={last} />;
}
