import { adminT } from "@/lib/admin/lang-server";
import { FileText, Plus } from "lucide-react";
import Link from "next/link";
import { formatDay } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { PURCHASE_STATUS, type PurchaseStatus, isPurchaseStatus, purchasePill } from "@/lib/stock/purchase";
import { supabaseServer } from "@/lib/supabase/server";
import { FirstRun, primaryLook } from "@/components/admin/ui";
import { StockNav } from "../StockNav";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Bons de commande") };
}

const OPEN: PurchaseStatus[] = ["draft", "sent", "partial"];

/** purchase orders: what is still to come first */
export default async function Purchases({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const t = await adminT();
  const me = await requireCan("purchasing.read", "stock.move");
  const { statut = "" } = await searchParams;
  const sb = await supabaseServer();
  let q = sb.from("purchase_list").select("id, number, status, supplier_name, expected_on, sent_at, created_at, lines").order("created_at", { ascending: false }).limit(200);
  q = isPurchaseStatus(statut) ? q.eq("status", statut) : statut === "tous" ? q : q.in("status", OPEN);
  const { data, error } = await q;
  const rows = data ?? [];
  // no purchase order at all yet, in any status: the page says what it is for (CON-314)
  const fresh = !error && rows.length === 0
    && (statut === "tous" || (await sb.from("purchase_list").select("id", { count: "exact", head: true })).count === 0);
  const writer = can(me.role, "purchasing.write");
  const chip = (v: string, label: string) => (
    <li><Link className="chip" href={v ? `/admin/stock/commandes?statut=${v}` : "/admin/stock/commandes"} aria-current={statut === v ? "page" : undefined}>{label}</Link></li>
  );
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("Bons de commande")}</h1>
          <p className="meta" data-purchase-summary>{rows.length ? t.n(rows.length, "{n} bon", "{n} bons") : t("Aucun bon")}</p>
        </div>
        {writer && !fresh && <Link className="btn btn-small" href="/admin/stock/commandes/new" data-purchase-new><Plus aria-hidden="true" strokeWidth={1.75} />{t("Nouveau bon")}</Link>}
      </header>
      <StockNav here="purchases" role={me.role} />
      {fresh || (
        <nav aria-label={t("Statut")}>
          <ul className="row chips">
            {chip("", t("En cours"))}
            {chip("received", t("Reçus"))}
            {chip("cancelled", t("Annulés"))}
            {chip("tous", t("Tous"))}
          </ul>
        </nav>
      )}
      {fresh ? (
        <FirstRun
          icon="clipboard-list" help="stock" title={t("Aucun bon de commande.")}
          line={t("Un bon dit à un fournisseur ce qu'il faut livrer. Préparez-le quand un matériau passe sous son minimum, puis notez ce qui arrive : le stock se met à jour.")}
          action={writer ? <Link className={primaryLook} href="/admin/stock/commandes/new" data-first-action>{t("Nouveau bon")}</Link> : undefined}
        />
      ) : error ? (
        <p className="alert alert-bad" role="alert">{t("Les bons n'ont pas pu être lus. Rechargez la page.")}</p>
      ) : rows.length === 0 ? (
        <p className="card empty">
          <FileText aria-hidden="true" strokeWidth={1.75} />
          <span>{statut ? t("Aucun bon ici.") : writer ? t("Aucun bon en cours. Quand un matériau passe sous son minimum, préparez un bon depuis le stock.") : t("Aucune livraison fournisseur attendue.")}</span>
        </p>
      ) : (
        <ul className="list" data-purchases>
          {rows.map((r) => (
            <li key={r.id} data-purchase={r.number}>
              <div className="list-main">
                <Link className="who" href={`/admin/stock/commandes/${r.number}`}>
                  <strong>{r.supplier_name}</strong>
                  <span className="meta">
                    {r.number}, {t.n(r.lines!, "{n} ligne", "{n} lignes")}
                    {r.expected_on ? `, ${t("attendu le {date}", { date: formatDay(r.expected_on) })}` : ""}

                  </span>
                </Link>
                <span className={purchasePill(r.status as PurchaseStatus)} data-purchase-status={r.status}>{t(PURCHASE_STATUS[r.status as PurchaseStatus])}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
