import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { todayLocal, formatDay } from "@/lib/admin/time";
import { KIND_LABEL, MATERIAL_KINDS, type MaterialKind, type Unit } from "@/lib/stock/bom";
import { variantLabel } from "@/lib/stock/form";
import { supabaseServer } from "@/lib/supabase/server";
import { StockNav } from "../StockNav";
import { CountForm } from "./CountForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Inventaire") };
}

/** the count screen for the phone: type what is on the shelf, by kind */
export default async function Count() {
  const t = await adminT();
  const me = await requireCan("stock.move");
  const sb = await supabaseServer();
  const { data, error } = await sb.from("material_list").select("id, name, kind, variant, unit, on_hand").eq("active", true).order("name");
  const rows = (data ?? []).map((m) => ({
    id: m.id!, name: m.name!, unit: m.unit as Unit, on_hand: Number(m.on_hand), kind: m.kind as MaterialKind,
    detail: [t(KIND_LABEL[m.kind as MaterialKind]), variantLabel(m.kind!, m.variant, t)].filter(Boolean).join(", "),
  }));
  const groups = MATERIAL_KINDS.map((k) => ({ kind: k, label: t(KIND_LABEL[k]), rows: rows.filter((r) => r.kind === k) })).filter((g) => g.rows.length);
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("Inventaire")}</h1>
          <p className="meta">{t("Comptez ce qui est sur l'étagère et écrivez-le. Laissez vide ce que vous ne comptez pas.")}</p>
        </div>
      </header>
      <StockNav here="count" role={me.role} />
      {error ? (
        <p className="alert alert-bad" role="alert">{t("Le stock n'a pas pu être lu. Rechargez la page.")}</p>
      ) : rows.length === 0 ? (
        <p className="card empty"><span>{t("Aucun matériau à compter.")}</span></p>
      ) : (
        <CountForm groups={groups} reason={t("Inventaire du {date}", { date: formatDay(todayLocal()) })} />
      )}
    </>
  );
}
