import { adminT } from "@/lib/admin/lang-server";
import { FileText, Plus } from "lucide-react";
import Link from "next/link";
import { formatDay } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { PURCHASE_STATUS, type PurchaseStatus, isPurchaseStatus, purchasePill } from "@/lib/stock/purchase";
import { supabaseServer } from "@/lib/supabase/server";
import { StockNav } from "../StockNav";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Bons de commande") };
}

const OPEN: PurchaseStatus[] = ["draft", "sent", "partial"];

/** purchase orders: what is still to come first */
export default async function Purchases({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const me = await requireCan("purchasing.read", "stock.move");
  const { statut = "" } = await searchParams;
  const sb = await supabaseServer();
  let q = sb.from("purchase_list").select("id, number, status, supplier_name, expected_on, sent_at, created_at, lines").order("created_at", { ascending: false }).limit(200);
  q = isPurchaseStatus(statut) ? q.eq("status", statut) : statut === "tous" ? q : q.in("status", OPEN);
  const { data, error } = await q;
  const rows = data ?? [];
  const chip = (v: string, label: string) => (
    <li><Link className="chip" href={v ? `/admin/stock/commandes?statut=${v}` : "/admin/stock/commandes"} aria-current={statut === v ? "page" : undefined}>{label}</Link></li>
  );
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Bons de commande</h1>
          <p className="meta" data-purchase-summary>{rows.length ? `${rows.length} bon${rows.length > 1 ? "s" : ""}` : "Aucun bon"}</p>
        </div>
        {can(me.role, "purchasing.write") && <Link className="btn btn-small" href="/admin/stock/commandes/new" data-purchase-new><Plus aria-hidden="true" strokeWidth={1.75} />Nouveau bon</Link>}
      </header>
      <StockNav here="purchases" />
      <nav aria-label="Statut">
        <ul className="row chips">
          {chip("", "En cours")}
          {chip("received", "Reçus")}
          {chip("cancelled", "Annulés")}
          {chip("tous", "Tous")}
        </ul>
      </nav>
      {error ? (
        <p className="alert alert-bad" role="alert">Les bons n&apos;ont pas pu être lus. Rechargez la page.</p>
      ) : rows.length === 0 ? (
        <p className="card empty">
          <FileText aria-hidden="true" strokeWidth={1.75} />
          <span>{statut ? "Aucun bon ici." : can(me.role, "purchasing.write") ? "Aucun bon en cours. Quand un matériau passe sous son minimum, préparez un bon depuis le stock." : "Aucune livraison fournisseur attendue."}</span>
        </p>
      ) : (
        <ul className="list" data-purchases>
          {rows.map((r) => (
            <li key={r.id} data-purchase={r.number}>
              <div className="list-main">
                <Link className="who" href={`/admin/stock/commandes/${r.number}`}>
                  <strong>{r.supplier_name}</strong>
                  <span className="meta">
                    {r.number}, {r.lines} ligne{r.lines! > 1 ? "s" : ""}
                    {r.expected_on ? `, attendu le ${formatDay(r.expected_on)}` : ""}
                  </span>
                </Link>
                <span className={purchasePill(r.status as PurchaseStatus)} data-purchase-status={r.status}>{PURCHASE_STATUS[r.status as PurchaseStatus]}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
