import { adminT } from "@/lib/admin/lang-server";
import { ArrowRight, Banknote, Hammer, MessageCircle, Phone } from "lucide-react";
import { ActionMenu, type ActionMenuItem } from "@/components/admin/ui/ActionMenu";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { StickyAction } from "@/components/admin/ui/StickyAction";
import Link from "next/link";
import { formatPhone, toE164 } from "@/lib/admin/phone";
import AdminNotFound from "@/app/admin/(app)/not-found";
import { can } from "@/lib/admin/permissions/matrix";
import { ORDER_STATUS, PAYMENT_LABEL, customerWhatsApp } from "@/lib/admin/orders";
import { formatDateTime, formatDay, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { studioQuery } from "@/lib/design/orderLine";
import type { CartLine } from "@/lib/shop/order";
import { formatMAD } from "@/lib/money";
import { dhToC } from "@/lib/shop/orderMoney";
import { PAY_KIND, PAY_METHOD, type PayKind, type PayMethod } from "@/lib/quotes/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { ConvertForm } from "./ConvertForm";
import { OrderForm } from "./OrderForm";
import { ReceiptsCard } from "./ReceiptsCard";
import { photoRef } from "@/lib/uploads/photo";
import { ShopPaymentBar } from "./ShopPayments";
import { VoidPayment } from "../../orders/[number]/OrderActions";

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
  if (!o) return <AdminNotFound />;
  // the atelier order made from this one, if any (CON-24). If the lookup fails (e.g. the link
  // column is not migrated yet), offer nothing rather than a button that cannot work.
  // the money, from the one payments ledger (CON-52, ADR 0020); `paid` beyond the rows was typed
  // by hand before the ledger, with no method or date
  const [{ data: atelier, error: linkError }, { data: pays }, { data: unrecordedC }, { data: receipts }] = await Promise.all([
    sb.from("orders").select("number").eq("shop_order_id", o.id).maybeSingle(),
    sb.from("payments").select("id, kind, method, amount_c, received_on, note, voided_at, void_reason").eq("shop_order_id", o.id).order("created_at"),
    sb.rpc("shop_unrecorded_c", { p_shop: o.id }),
    sb.from("shop_receipts").select("id, path, mime, expected_c, status, reason, created_at, decided_at").eq("shop_order_id", o.id).order("created_at", { ascending: false }),
  ]);
  const unrecorded = Number(unrecordedC ?? 0);
  const leftC = Math.max(o.total_c - o.paid_c, 0);
  const depositLeftC = Math.max(o.deposit_c - o.paid_c, 0);
  const canPay = !atelier && !linkError && o.status !== "cancelled" && leftC > 0 && can(me.role, "payments.write");
  const canVoid = !atelier && can(me.role, "pricing.override");
  const lines = o.lines as unknown as CartLine[];
  const first = o.customer_name.split(" ")[0];
  const msg = o.lang === "en"
    ? `Hello ${first}, this is Interya about your order ${o.ref}.`
    : `Bonjour ${first}, c’est Interya au sujet de votre commande ${o.ref}.`;
  const wa = customerWhatsApp(o.phone, msg);
  const tel = `tel:${o.phone.replace(/[^+\d]/g, "")}`;
  const icon = (I: typeof Phone) => <I aria-hidden="true" strokeWidth={1.75} />;
  const canConvert = !atelier && !linkError && o.status !== "cancelled" && can(me.role, "sales.write");

  // the one next step (CON-251, spec D13): once it is atelier work, that order; before, a word to the client
  const primary = atelier ? (
    <Link className="btn" href={`/admin/orders/${atelier.number}`} data-next="atelier">{icon(ArrowRight)}{t("Ouvrir {number}", { number: atelier.number })}</Link>
  ) : o.status !== "cancelled" ? (
    <a className="btn" href={wa} target="_blank" rel="noopener" data-next="whatsapp">{icon(MessageCircle)}{t("Écrire sur WhatsApp")}</a>
  ) : null;
  const items: ActionMenuItem[] = [];
  if (o.status === "cancelled" || atelier) items.push({ id: "wa", label: t("Écrire sur WhatsApp"), icon: icon(MessageCircle), href: wa, target: "_blank", rel: "noopener" });
  items.push({ id: "tel", label: t("Appeler"), icon: icon(Phone), href: tel });
  if (canPay || canConvert) items.push({ type: "divider" });
  if (canPay) items.push({ id: "pay", label: t("Noter un paiement"), icon: icon(Banknote), href: "#paiements" });
  if (canConvert) items.push({ id: "convert", label: t("Créer la commande atelier"), icon: icon(Hammer), href: "#convertir" });
  const more = <ActionMenu items={items} />;

  return (
    <>
      <PageHeader
        crumbs={[{ label: t("Commandes boutique"), href: "/admin/commandes" }]} title={`${o.ref} — ${o.customer_name}`}
        status={<span className={`pill ${ORDER_STATUS[o.status].pill}`}>{t(ORDER_STATUS[o.status].label)}</span>}
        subtitle={formatDateTime(o.created_at)}
        primary={primary} more={more} stickyOnPhone
      />
      <StickyAction>{primary}{more}</StickyAction>
      <section className="card stack">
        <h2>{t("Client")}</h2>
        <p>{o.customer_name}<br /><a className="link" href={tel}>{formatPhone(toE164(o.phone) ?? o.phone)}</a>{o.email ? <><br />{o.email}</> : null}<br />{o.city}{o.address ? `, ${o.address}` : ""}<br />{t("Livraison : {zone}", { zone: o.zone })}</p>
        {o.note && <p className="muted">« {o.note} »</p>}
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
                  {studioQuery(l) && <a className="link" href={`/${o.lang}/configurateur?${studioQuery(l)}`} target="_blank" rel="noopener" data-open-3d>{t("Ouvrir en 3D")}</a>}
                  {photoRef(l.upload) && <a className="link" href={photoRef(l.upload)!} target="_blank" rel="noopener noreferrer">{t("Image du client")}</a>}
                </span>
                <span className="row">{l.estimate && <span className="pill">{t("Estimation")}</span>}<strong>{formatMAD(dhToC(l.unit * l.qty))}</strong></span>
              </div>
            </li>
          ))}
        </ul>
        <p>{t("Sous-total {amount}", { amount: formatMAD(o.subtotal_c) })} · {t("Livraison {amount}", { amount: formatMAD(o.delivery_c) })} · <strong>{t("Total {amount}", { amount: formatMAD(o.total_c) })}</strong>{o.deposit_c ? ` · ${t("Acompte {amount}", { amount: formatMAD(o.deposit_c) })}` : ""}</p>
        <p className="meta">{t("Paiement choisi : {method}", { method: PAYMENT_LABEL[o.payment_method] ? t(PAYMENT_LABEL[o.payment_method]) : o.payment_method })}{o.has_estimate ? t(" · Prix estimé : confirmez le prix final au client avant fabrication.") : ""}</p>
      </section>
      <ReceiptsCard rows={receipts ?? []} leftC={leftC} canDecide={can(me.role, "payments.write") && o.status !== "cancelled" && leftC > 0} today={todayLocal()} />
      <section className="card stack" aria-labelledby="pay-title" id="paiements" data-shop-payments>
        <h2 id="pay-title">{t("Paiements")}</h2>
        <p>
          {t("Payé : {paid} sur {total}", { paid: formatMAD(o.paid_c), total: formatMAD(o.total_c) })}
          {leftC > 0 && o.status !== "cancelled" ? ` · ${t("reste {amount}", { amount: formatMAD(leftC) })}` : ""}
        </p>
        {unrecorded > 0 && <p className="help">{t("Dont {amount} notés à la main avant le registre des paiements, sans moyen ni date.", { amount: formatMAD(unrecorded) })}</p>}
        {pays && pays.length > 0 ? (
          <ul className="list pays">
            {pays.map((p) => (
              <li key={p.id} data-payment={p.kind} className={p.voided_at ? "voided" : undefined}>
                <div className="list-main">
                  <span className="who">
                    <strong>{p.kind === "refund" ? "−" : ""}{formatMAD(p.amount_c)} <span className="meta">{t(PAY_KIND[p.kind as PayKind])}</span></strong>
                    <span className="meta">
                      {t("{method}, le {date}", { method: t(PAY_METHOD[p.method as PayMethod]), date: formatDay(p.received_on) })}
                      {p.note ? `. ${p.note}` : ""}
                    </span>
                    {p.voided_at && <span className="meta">{t("Barré : {reason}", { reason: p.void_reason ?? "" })}</span>}
                  </span>
                  {p.voided_at && <span className="row"><span className="pill pill-bad">{t("Barré")}</span></span>}
                </div>
                {!p.voided_at && canVoid && p.method !== "cmi" && <div className="row"><VoidPayment payment={p.id} /></div>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{t("Aucun paiement noté pour l'instant.")}</p>
        )}
        {atelier && <p className="help">{t("Les paiements se suivent maintenant dans la commande atelier {number}.", { number: atelier.number })}</p>}
        {canPay && <ShopPaymentBar ref_={o.ref} leftC={leftC} depositLeftC={depositLeftC} today={todayLocal()} />}
      </section>
      {atelier ? (
        <section className="card stack" aria-labelledby="atelier-title">
          <h2 id="atelier-title">{t("Commande atelier")}</h2>
          <p>{t("Transformée en commande atelier")} <strong style={{ whiteSpace: "nowrap" }}>{atelier.number}</strong>{t(" : production, livraison, facture et SAV se suivent là-bas.")}</p>
          {unrecorded > 0 && <p className="help">{t("{amount} notés à la main avant le registre des paiements, sans moyen ni date : enregistrez-les dans les paiements de la commande atelier.", { amount: formatMAD(unrecorded) })}</p>}
        </section>
      ) : (
        canConvert && <ConvertForm key={`convert-${o.version}`} o={{ ref: o.ref, version: o.version, total: formatMAD(o.total_c), paid: o.paid_c > 0 ? formatMAD(o.paid_c) : null, unrecorded: unrecorded > 0 ? formatMAD(unrecorded) : null, estimate: o.has_estimate || lines.some((l) => l.estimate) }} />
      )}
      <OrderForm key={`follow-${o.version}`} o={{ ref: o.ref, version: o.version, status: o.status, staff_note: o.staff_note }} />
    </>
  );
}
