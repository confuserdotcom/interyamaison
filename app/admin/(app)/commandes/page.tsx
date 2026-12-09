import { Inbox } from "lucide-react";
import Link from "next/link";
import { ORDER_STATUS, PAYMENT_LABEL, type OrderStatus, orderStatuses } from "@/lib/admin/orders";
import { formatDateTime } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { mad } from "@/lib/shop/order";
import { supabaseServer } from "@/lib/supabase/server";
import { ShopNav } from "../boutique/ShopNav";

export const metadata = { title: "Commandes boutique" };

export default async function Orders({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  await requireCan("sales.read");
  const { statut } = await searchParams;
  const sb = await supabaseServer();
  let q = sb.from("shop_orders").select("ref, created_at, status, payment_method, payment_status, customer_name, city, total, deposit, has_estimate").order("created_at", { ascending: false }).limit(200);
  if (statut && orderStatuses.includes(statut as OrderStatus)) q = q.eq("status", statut as OrderStatus);
  else if (statut !== "toutes") q = q.not("status", "in", "(delivered,cancelled)");
  const { data: orders, error } = await q;
  return (
    <>
      <header className="page-head"><div><h1>Commandes boutique</h1><p className="meta">Les commandes passées en ligne, avec leurs filtres de la boutique. La liste Commandes les montre aussi, avec celles de l’atelier.</p></div></header>
      <ShopNav here="/admin/commandes" />
      <nav aria-label="Filtrer">
        <ul className="subnav">
          <li><Link href="/admin/commandes" aria-current={!statut ? "page" : undefined}>En cours</Link></li>
          {orderStatuses.map((s) => <li key={s}><Link href={`/admin/commandes?statut=${s}`} aria-current={statut === s ? "page" : undefined}>{ORDER_STATUS[s].label}</Link></li>)}
          <li><Link href="/admin/commandes?statut=toutes" aria-current={statut === "toutes" ? "page" : undefined}>Toutes</Link></li>
        </ul>
      </nav>
      {error && <p className="msg-error">Lecture impossible : {error.message}</p>}
      {!orders?.length ? (
        <p className="empty"><Inbox aria-hidden="true" strokeWidth={1.75} /><span>Aucune commande ici.</span></p>
      ) : (
        <ul className="list">
          {orders.map((o) => (
            <li key={o.ref}>
              <div className="list-main">
                <span className="who">
                  <strong><Link className="link" href={`/admin/commandes/${o.ref}`}>{o.ref}</Link> — {o.customer_name}</strong>
                  <span className="meta">{formatDateTime(o.created_at)} · {o.city} · {PAYMENT_LABEL[o.payment_method] ?? o.payment_method}</span>
                </span>
                <span className="row">
                  <span className={`pill ${ORDER_STATUS[o.status].pill}`}>{ORDER_STATUS[o.status].label}</span>
                  {o.has_estimate && <span className="pill">Prix à confirmer</span>}
                  <strong>{mad(o.total)}</strong>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
