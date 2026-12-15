import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import Link from "next/link";
import { formatMAD } from "@/lib/money";
import { KIND_LABEL, type MaterialKind, type Unit, qtyLabel } from "@/lib/stock/bom";
import { variantLabel } from "@/lib/stock/form";
import { supabaseServer } from "@/lib/supabase/server";
import { MaterialsActions } from "./MaterialsActions";

const STATE: Record<string, string> = { reserved: fr("réservé"), used: fr("découpé"), released: fr("libéré") };

/** what the order uses from the stock; for the manager, its material cost and margin */
export async function MaterialsCard({ orderId, number, agreed, manager, locked }: { orderId: string; number: string; agreed: number; manager: boolean; locked: boolean }) {
  const t = await adminT();
  const sb = await supabaseServer();
  const [{ data: rows }, { data: mats }, cost] = await Promise.all([
    sb.from("reservation_list").select("id, qty, state, by_hand, material_name, kind, variant, unit, item_label").eq("order_id", orderId).neq("state", "released").order("created_at"),
    locked ? Promise.resolve({ data: [] }) : sb.from("material_list").select("id, name, unit").eq("active", true).order("name"),
    manager ? sb.rpc("order_cost", { p_order: orderId }).single() : Promise.resolve({ data: null }),
  ]);
  const list = rows ?? [];
  const c = cost.data as { cost_c: number; missing: number } | null;
  return (
    <section className="card stack" aria-labelledby="h-materials" id="materiaux" data-materials>
      <div className="card-head">
        <h2 id="h-materials">{t("Matériaux")}</h2>
        <Link className="link" href="/admin/stock">{t("Stock")}</Link>
      </div>
      {list.length === 0 ? (
        <p className="meta" data-materials-empty>{t("Aucun matériau réservé. Les miroirs du configurateur se calculent seuls ; ajoutez à la main ceux mesurés chez le client.")}</p>
      ) : (
        <ul className="mini-list" data-materials-list>
          {list.map((r) => (
            <li key={r.id} data-reservation={r.state}>
              <strong>{r.material_name}</strong>
              <span className="meta">
                {qtyLabel(Number(r.qty), r.unit as Unit, t)}, {STATE[r.state!] ? t(STATE[r.state!]) : r.state}

                {r.item_label ? `, ${r.item_label}` : r.by_hand ? t(", ajouté à la main") : ""}
                {!r.material_name && r.kind ? `, ${t(KIND_LABEL[r.kind as MaterialKind])} ${variantLabel(r.kind, r.variant, t) ?? ""}` : ""}
              </span>
              {r.state === "reserved" && !locked && <MaterialsActions number={number} drop={r.id} />}
            </li>
          ))}
        </ul>
      )}
      {c && list.length > 0 && (
        <dl className="facts" data-margin>
          <div><dt>{t("Coût des matériaux")}</dt><dd data-cost>{formatMAD(c.cost_c)}</dd></div>
          <div><dt>{t("Marge sur matériaux")}</dt><dd data-margin-value>{formatMAD(agreed - c.cost_c)}</dd></div>
          {c.missing > 0 && <p className="meta">{t.n(c.missing, "{n} matériau sans prix d'achat : le coût est incomplet.", "{n} matériaux sans prix d'achat : le coût est incomplet.")}</p>
}
        </dl>
      )}
      {!locked && <MaterialsActions number={number} materials={(mats ?? []).map((m) => ({ id: m.id!, name: m.name!, unit: m.unit as Unit }))} />}
    </section>
  );
}
