import { MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ORDER_STATUS, PAYMENT_LABEL, customerWhatsApp } from "@/lib/admin/orders";
import { formatDateTime } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import type { CartLine } from "@/lib/shop/order";
import { mad } from "@/lib/shop/order";
import { supabaseServer } from "@/lib/supabase/server";
import { OrderForm } from "./OrderForm";

export const metadata = { title: "Commande" };

export default async function OrderPage({ params }: { params: Promise<{ ref: string }> }) {
  await requireCan("sales.read");
  const { ref } = await params;
  const sb = await supabaseServer();
  const { data: o } = await sb.from("shop_orders").select("*").eq("ref", ref).maybeSingle();
  if (!o) notFound();
  const lines = o.lines as unknown as CartLine[];
  const first = o.customer_name.split(" ")[0];
  const msg = o.lang === "en"
    ? `Hello ${first}, this is Interya about your order ${o.ref}.`
    : `Bonjour ${first}, c’est Interya au sujet de votre commande ${o.ref}.`;
  return (
    <>
      <header className="page-head">
        <div>
          <p className="meta"><Link className="link" href="/admin/commandes">Commandes boutique</Link></p>
          <h1>{o.ref} — {o.customer_name}</h1>
          <p className="meta">{formatDateTime(o.created_at)} · <span className={`pill ${ORDER_STATUS[o.status].pill}`}>{ORDER_STATUS[o.status].label}</span></p>
        </div>
      </header>
      <section className="card stack">
        <h2>Client</h2>
        <p>{o.customer_name}<br />{o.phone}{o.email ? <><br />{o.email}</> : null}<br />{o.city}{o.address ? `, ${o.address}` : ""}<br />Livraison : {o.zone}</p>
        {o.note && <p className="muted">« {o.note} »</p>}
        <div className="row">
          <a className="btn" href={customerWhatsApp(o.phone, msg)}><MessageCircle aria-hidden="true" strokeWidth={1.75} /> WhatsApp</a>
          <a className="btn btn-quiet" href={`tel:${o.phone.replace(/[^+\d]/g, "")}`}><Phone aria-hidden="true" strokeWidth={1.75} /> Appeler</a>
        </div>
      </section>
      <section className="card stack">
        <h2>Pièces</h2>
        <ul className="list">
          {lines.map((l) => (
            <li key={l.id}>
              <div className="list-main">
                <span className="who">
                  <strong>{l.qty} × {l.title}</strong>
                  <span className="meta">{l.detail}</span>
                  {l.config && <a className="link" href={`/${o.lang}/configurateur?${l.config.query}`} target="_blank" rel="noopener">Ouvrir en 3D</a>}
                  {l.upload && <a className="link" href={l.upload} target="_blank" rel="noopener">Image du client</a>}
                </span>
                <span className="row">{l.estimate && <span className="pill">Estimation</span>}<strong>{mad(l.unit * l.qty)}</strong></span>
              </div>
            </li>
          ))}
        </ul>
        <p>Sous-total {mad(o.subtotal)} · Livraison {mad(o.delivery)} · <strong>Total {mad(o.total)}</strong>{o.deposit ? ` · Acompte ${mad(o.deposit)}` : ""}</p>
        <p className="meta">Paiement choisi : {PAYMENT_LABEL[o.payment_method] ?? o.payment_method}{o.has_estimate ? " · Prix estimé : confirmez le prix final au client avant fabrication." : ""}</p>
      </section>
      <OrderForm o={{ ref: o.ref, version: o.version, status: o.status, payment_status: o.payment_status, paid: o.paid, staff_note: o.staff_note }} />
    </>
  );
}
