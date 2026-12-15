import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { BackLink } from "../BackLink";
import { MaterialForm } from "../MaterialForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Nouveau matériau") };
}

export default async function NewMaterial() {
  const t = await adminT();
  await requireCan("purchasing.write");
  const sb = await supabaseServer();
  const { data: suppliers } = await sb.from("suppliers").select("id, name").eq("active", true).order("name");
  return (
    <>
      <BackLink />
      <header className="page-head"><h1>{t("Nouveau matériau")}</h1></header>
      <MaterialForm suppliers={suppliers ?? []}
        v={{ name: "", kind: "glass", variant: "", unit: "m2", cost: "", min: "", supplier: "", note: "", active: true, locked: false }} />
    </>
  );
}
