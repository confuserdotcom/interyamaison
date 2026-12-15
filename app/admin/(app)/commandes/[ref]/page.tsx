import { adminT } from "@/lib/admin/lang-server";
import { ArrowRight, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/lib/admin/permissions/matrix";
import { ORDER_STATUS, PAYMENT_LABEL, customerWhatsApp } from "@/lib/admin/orders";
import { formatDateTime } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import type { CartLine } from "@/lib/shop/order";
import { mad } from "@/lib/shop/order";
import { supabaseServer } from "@/lib/supabase/server";
import { ConvertForm } from "./ConvertForm";
import { OrderForm } from "./OrderForm";
import { photoRef } from "@/lib/uploads/photo";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Commande") };
}

export default async function OrderPage({ params }: { params: Promise<{ ref: string }> }) {
  const t = await adminT();
  const me = await requireCan("sales.read");
  const { ref } = await params;
  const sb = await supabaseServer();
  const { data: o } = await sb.from("shop_orders").select("*").eq("ref", ref).maybeSingle();
  if (!o) notFound();
  // the atelier order made from this one, if any (CON-24). If the lookup fails (e.g. the link
  // column is not migrated yet), offer nothing rather than a button that cannot work.
  const { data: atelier, error: linkError } = await sb.from("orders").select("number").eq("shop_order_id", o.id).maybeSingle();
  const lines = o.lines as unknown as CartLine[];
  const first = o.customer_name.split(" ")[0];
  const msg = o.lang === "en"
    ? `Hello ${first}, this is Interya about your order ${o.ref}.`
    : `Bonjour ${first}, c’est Interya au sujet de votre commande ${o.ref}.`;
  return (
    <>
      <header className="page-head">
        <div>
          <p className="meta"><Link className="link" href="/admin/commandes">{t("Commandes boutique")}</Link></p>
          <h1>{o.ref} — {o.customer_name}</h1>
          <p className="meta">{formatDateTime(o.created_at)} · <span className={`pill ${ORDER_STATUS[o.status].pill}`}>{t(ORDER_STATUS[o.status].label)}</span></p>
        </div>
      </header>
      <section className="card stack">
        <h2>{t("Client")}</h2>
        <p>{o.customer_name}<br />{o.phone}{o.email ? <><br />{o.email}</> : null}<br />{o.city}{o.address ? `, ${o.address}` : ""}<br />{t("Livraison : {zone}", { zone: o.zone })}</p>
        {o.note && <p className="muted">« {o.note} »</p>}
        <div className="row">
          <a className="btn" href={customerWhatsApp(o.phone, msg)}><MessageCircle aria-hidden="true" strokeWidth={1.75} /> WhatsApp</a>
          <a className="btn btn-quiet" href={`tel:${o.phone.replace(/[^+\d]/g, "")}`}><Phone aria-hidden="true" strokeWidth={1.75} /> {t("Appeler")}</a>
        </div>
      </section>
      <section className="card stack">
        <h2>{t("Pièces")}</h2>
        <ul className="list">
          {lines.map((l) => (
            <li key={l.id}>
              <div className="list-main">
                <span className="who">
                  <strong>{l.qty} × {l.title}</strong>
                  <span className="meta">{l.detail}</span>
                  {l.config && <a className="link" href={`/${o.lang}/configurateur?${l.config.query}`} target="_blank" rel="noopener">{t("Ouvrir en 3D")}</a>}
                  {photoRef(l.upload) && <a className="link" href={photoRef(l.upload)!} target="_blank" rel="noopener noreferrer">{t("Image du client")}</a>}
                </span>
                <span className="row">{l.estimate && <span className="pill">{t("Estimation")}</span>}<strong>{mad(l.unit * l.qty)}</strong></span>
              </div>
            </li>
          ))}
        </ul>
        <p>{t("Sous-total {amount}", { amount: mad(o.subtotal) })} · {t("Livraison {amount}", { amount: mad(o.delivery) })} · <strong>{t("Total {amount}", { amount: mad(o.total) })}</strong>{o.deposit ? ` · ${t("Acompte {amount}", { amount: mad(o.deposit) })}` : ""}</p>
        <p className="meta">{t("Paiement choisi : {method}", { method: PAYMENT_LABEL[o.payment_method] ? t(PAYMENT_LABEL[o.payment_method]) : o.payment_method })}{o.has_estimate ? t(" · Prix estimé : confirmez le prix final au client avant fabrication.") : ""}</p>
      </section>
      {atelier ? (
        <section className="card stack" aria-labelledby="atelier-title">
          <h2 id="atelier-title">{t("Commande atelier")}</h2>
          <p>{t("Transformée en commande atelier")} <strong style={{ whiteSpace: "nowrap" }}>{atelier.number}</strong>{t(" : production, livraison, facture et SAV se suivent là-bas.")}</p>
          {o.paid > 0 && <p className="help">{t("{amount} déjà encaissés sur la boutique : enregistrez-les dans les paiements de la commande atelier, avec le moyen et la date.", { amount: mad(o.paid) })}</p>}
          <p><Link className="btn btn-quiet" href={`/admin/orders/${atelier.number}`}>{t("Ouvrir {number}", { number: atelier.number })} <ArrowRight
 aria-hidden="true" strokeWidth={1.75} /></Link></p>
        </section>
      ) : (
        !linkError && o.status !== "cancelled" && can(me.role, "sales.write") && <ConvertForm o={{ ref: o.ref, version: o.version, total: mad(o.total), paid: o.paid > 0 ? mad(o.paid) : null, estimate: o.has_estimate || lines.some((l) => l.estimate) }} />
      )}
      <OrderForm o={{ ref: o.ref, version: o.version, status: o.status, payment_status: o.payment_status, paid: o.paid, staff_note: o.staff_note }} />
    </>
  );
}
