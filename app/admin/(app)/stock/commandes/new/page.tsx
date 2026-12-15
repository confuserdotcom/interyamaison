import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { toOrder } from "@/lib/stock/purchase";
import { BackLink } from "../../BackLink";
import { PurchaseForm } from "../PurchaseForm";
import { formOptions } from "../data";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Nouveau bon de commande") };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** a new purchase order; ?fournisseur=<id> starts it with that supplier's materials under their minimum */
export default async function NewPurchase({ searchParams }: { searchParams: Promise<{ fournisseur?: string }> }) {
  const t = await adminT();
  await requireCan("purchasing.write");
  const { fournisseur = "" } = await searchParams;
  const { suppliers, materials } = await formOptions();
  const sup = UUID.test(fournisseur) && suppliers.some((s) => s.id === fournisseur) ? fournisseur : "";
  const lines = sup
    ? materials.filter((m) => m.supplier_id === sup && m.low)
        .map((m) => ({ material: m.id, qty: String(toOrder(m)).replace(".", ","), cost: m.cost }))
        .filter((l) => l.qty !== "0")
    : [];
  return (
    <>
      <BackLink href="/admin/stock/commandes" label={t("Bons de commande")} />
      <header className="page-head">
        <div>
          <h1>{t("Nouveau bon de commande")}</h1>
          {lines.length > 0 && <p className="meta" data-prefilled>{t.n(lines.length, "{n} matériau sous le minimum, quantité pour revenir au double du minimum.", "{n} matériaux sous le minimum, quantité pour revenir au double du minimum.")}
</p>}
        </div>
      </header>
      {suppliers.length === 0 ? (
        <p className="card empty"><span>{t("Ajoutez d'abord un fournisseur dans l'onglet Fournisseurs.")}</span></p>
      ) : (
        <PurchaseForm suppliers={suppliers} materials={materials} v={{ supplier: sup, expected: "", note: "", lines }} />
      )}
    </>
  );
}
