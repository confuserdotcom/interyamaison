import { adminT } from "@/lib/admin/lang-server";
import type { T } from "@/lib/admin/i18n";
import { Ban, Banknote, Camera, FileText, FileMinus, Hammer, CircleDollarSign, CreditCard, Flag, MessageCircle, Phone, Mail, PackageCheck, StickyNote, Truck, CalendarDays, Undo2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatPhone, waDigits } from "@/lib/admin/phone";
import { dayKey, formatDateTime, formatDay, todayLocal } from "@/lib/admin/time";
import type { CaseKind, CaseStatus } from "@/lib/aftersales/labels";
import { AfterSalesCard } from "./AfterSalesCard";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { getBusiness } from "@/lib/businessFacts";
import { formatMAD } from "@/lib/money";
import {
  DEPOSIT_OUTCOME, ORDER_STATUS, PAY_KIND, PAY_METHOD, type DepositOutcome, type OrderStatus, type PayKind, type PayMethod, orderPill,
} from "@/lib/quotes/labels";
import type { Line } from "@/lib/quotes/lines";
import { paymentReminder } from "@/lib/quotes/message";
import { cmiConfig } from "@/lib/payments/cmi";
import { SITE_URL } from "@/lib/site";
import { supabaseServer } from "@/lib/supabase/server";
import { linkMessage, trackUrl } from "@/lib/track/messages";
import { reviewWhatsApp } from "@/lib/automations/messages";
import { type OrderReview, ReviewCard } from "./ReviewCard";
import { ClientLink } from "../../ClientLink";
import { QuoteDoc } from "../../quotes/QuoteDoc";
import { CourierPaidButton, ManagerForms, OrderNoteForm, PaymentBar, StepForm, VoidPayment } from "./OrderActions";
import { PayLinks } from "./PayLinks";
import { type WorkItem, WorkCard } from "./WorkCard";
import { type GalleryPhoto, GalleryCard } from "./GalleryCard";
import { type Photo, PhotoCard } from "./PhotoCard";
import { type Delivery, DeliveryCard } from "./DeliveryCard";
import { MaterialsCard } from "./MaterialsCard";
import { type OrderInvoice, type Payable, InvoiceCard } from "./InvoiceCard";
import { MODE_LABEL } from "@/lib/deliveries/plan";
import { viewLinks } from "@/lib/production/photos";
import { STEPS, STEP_LABEL, type Step } from "@/lib/production/steps";
import { ORDER_STAGES, nextStep, orderStage } from "@/lib/orders/next";
import { StatusStepper } from "@/components/admin/ui/StatusStepper";
import { OrderHeader } from "./OrderHeader";
import { OrderSide } from "./OrderSide";
import { OrderTabs } from "./OrderTabs";
import { pickTab } from "./tabs";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Commande") };
}

const ICON = {
  created: PackageCheck, note: StickyNote, whatsapp: MessageCircle, call: Phone, email: Mail, status: Flag, due: CalendarDays,
  payment: Banknote, payment_void: Undo2, courier_paid: Truck, price: CircleDollarSign, cancel: Ban,
  pay_link: CreditCard, pay_link_cancel: CreditCard, step: Hammer, photo: Camera, delivery: Truck, invoice: FileText, credit_note: FileMinus,
} as const;

/** the client's answer about the site, as the history tells it */
function galleryText(t: T, ok: boolean, client: boolean, removed: number): string {
  const gone = removed ? ` ${t.n(removed, "({n} photo retirée)", "({n} photos retirées)")}` : "";
  if (client) return (ok ? t("a accepté que les photos de sa commande soient montrées sur le site, sur son lien de suivi") : t("a refusé que les photos de sa commande soient montrées sur le site, sur son lien de suivi")) + gone;
  return (ok ? t("a noté que le client accepte que les photos de sa commande soient montrées sur le site") : t("a noté que le client refuse que les photos de sa commande soient montrées sur le site")) + gone;
}

export default async function OrderPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ tab?: string }> }) {
  const t = await adminT();
  const me = await requireCan("sales.read");
  const { number } = await params;
  if (!/^C-\d{4}-\d{4,}$/.test(number)) notFound();
  const sb = await supabaseServer();
  const { data: o } = await sb.from("orders").select("*, clients(id, name, phone, email, city, lang, kind), quotes(number, deposit_pct), requests(number)").eq("number", number).maybeSingle();
  if (!o || !o.clients) notFound();
  const c = o.clients;

  const [{ data: items }, { data: pays }, { data: events }, { data: money }, { data: team }, b, { data: links }, { data: track }, { data: work }, { data: shots }, { data: dels }, { data: review }] = await Promise.all([
    sb.from("order_items").select("id, kind, label, detail, qty, unit_c, discount_c").eq("order_id", o.id).order("position"),
    sb.from("payments").select("*").eq("order_id", o.id).order("created_at"),
    sb.from("order_events").select("id, at, actor, kind, body, meta").eq("order_id", o.id).order("at").order("id"),
    sb.from("order_list").select("paid_c, held_c, left_c").eq("id", o.id).single(),
    sb.from("profiles").select("id, full_name"),
    getBusiness(),
    sb.from("payment_links").select("id, token, kind, amount_c, expires_at").eq("order_id", o.id).eq("status", "open").gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(1),
    sb.rpc("client_link_for", { p_quote: null as unknown as string, p_order: o.id }),
    sb.from("production_steps").select("id, item_id, step, done_at, done_by").eq("order_id", o.id).order("step"),
    sb.from("order_photos").select("id, path, step, delivery_id, shown, created_at, created_by").eq("order_id", o.id).order("created_at"),
    sb.from("deliveries").select("*, delivery_items(item_id)").eq("order_id", o.id).order("created_at"),
    sb.from("reviews").select("stars, text, status, reply").eq("order_id", o.id).maybeSingle(),
  ]);
  const [{ data: invRows }, { data: ready }, { data: lastBuyer }, { data: onSite }, { data: cases }] = await Promise.all([
    sb.from("invoices").select("id, number, kind, ttc_c, issued_on, payment_id, credits, reason").eq("order_id", o.id).order("created_at"),
    sb.rpc("invoicing_ready"),
    // what this client's last invoice carried: a company's ICE and address are asked once
    sb.from("invoices").select("buyer, orders!inner(client_id)").eq("orders.client_id", c.id).eq("kind", "invoice").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("gallery_photos").select("photo_id, caption_fr, caption_en").eq("order_id", o.id),
    sb.from("aftersales_cases").select("id, number, kind, status, created_at").eq("order_id", o.id).order("created_at", { ascending: false }),
  ]);
  const openLink = links?.[0] ? { id: links[0].id, url: `${SITE_URL}/payer/${links[0].token}`, kind: links[0].kind, amount_c: links[0].amount_c, expires_at: links[0].expires_at } : null;
  const names = new Map((team ?? []).map((p) => [p.id, p.full_name]));
  const by = (id: string | null) => (id ? names.get(id) ?? t("Ancien membre") : t("Le site"));
  const urls = await viewLinks([...(shots ?? []).map((p) => p.path), ...(dels ?? []).flatMap((d) => (d.signature_path ? [d.signature_path] : []))]);
  const photos: Photo[] = (shots ?? []).map((p) => ({
    id: p.id, url: urls.get(p.path) ?? null, step: p.step as Step | null, delivery: !!p.delivery_id, shown: p.shown, at: formatDateTime(p.created_at), who: by(p.created_by),
  }));
  const site = new Map((onSite ?? []).map((g) => [g.photo_id, g]));
  const galleryPhotos: GalleryPhoto[] = (shots ?? []).map((p) => ({
    id: p.id, url: urls.get(p.path) ?? null, published: site.has(p.id), fr: site.get(p.id)?.caption_fr ?? null, en: site.get(p.id)?.caption_en ?? null,
    label: p.delivery_id ? t("Photo de la livraison") : `${t("Photo de l'atelier")}${p.step ? `, ${t(STEP_LABEL[p.step as Step])}` : ""}`,
  }));
  const deliveries: Delivery[] = (dels ?? []).map((d) => ({
    id: d.id, version: d.version, mode: d.mode, status: d.status, planned_on: d.planned_on, slot: d.slot as Delivery["slot"],
    address: d.address, city: d.city, driver_id: d.driver_id, driver: d.driver_id ? by(d.driver_id) : null, install: d.install,
    courier: d.courier, tracking: d.tracking, tracking_url: d.tracking_url, fee_c: d.fee_c, cod_c: d.cod_c, note: d.note,
    out_at: d.out_at, delivered_at: d.delivered_at, signed_by: d.signed_by,
    signature: d.signature_path ? urls.get(d.signature_path) ?? null : null, items: d.delivery_items.map((x) => x.item_id),
  }));
  const photoSteps = STEPS.filter((s) => (work ?? []).some((x) => x.step === s));
  const workItems: WorkItem[] = (items ?? []).filter((i) => i.kind === "item").map((i) => ({
    id: i.id, label: i.label, qty: i.qty,
    steps: (work ?? []).filter((s) => s.item_id === i.id).map((s) => ({
      id: s.id, step: s.step as Step, done_at: s.done_at, who: s.done_at ? by(s.done_by) : null, when: s.done_at ? formatDateTime(s.done_at) : null,
    })),
  }));
  const paid = money?.paid_c ?? 0, held = money?.held_c ?? 0, left = money?.left_c ?? o.agreed_c;
  const depositLeft = Math.max(0, o.deposit_c - paid - held);
  const today = todayLocal();
  const status = o.status as OrderStatus;
  const cancelled = status === "cancelled";
  const tl = track?.[0];
  const trackLink = tl ? { id: tl.id, url: trackUrl(tl.token), expires_at: tl.expires_at, expired: !!tl.expires_at && tl.expires_at <= new Date().toISOString() } : null;
  const trackText = trackLink ? linkMessage({ lang: c.lang, client: c.name, atelier: b.name, number: o.number, status, url: trackLink.url }) : null;
  const delivered = status === "delivered" || status === "done";
  // the warranty runs from the first delivery that reached the client
  const firstDelivered = deliveries.map((d) => (d.status === "delivered" && d.delivered_at ? dayKey(d.delivered_at) : null)).filter((x): x is string => !!x).sort()[0] ?? null;
  const reviewAsk = delivered && !review && c.phone && trackLink && !trackLink.expired
    ? `https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(reviewWhatsApp({ lang: c.lang, client: c.name, atelier: b.name, number: o.number, url: trackLink.url }))}`
    : null;
  const reviewAsked = (events ?? []).some((e) => (e.kind === "whatsapp" && (e.body === "Avis demandé sur WhatsApp" || ((e.meta as { auto?: boolean } | null)?.auto && e.body?.includes("#avis"))))
    || (e.kind === "email" && (e.meta as { review?: boolean } | null)?.review));
  const invs = invRows ?? [];
  const creditOf = new Map(invs.filter((i) => i.credits).map((i) => [i.credits!, i.number]));
  const numberOf = new Map(invs.map((i) => [i.id, i.number]));
  const invoices: OrderInvoice[] = invs.map((i) => ({
    id: i.id, number: i.number, kind: i.kind, ttc_c: Number(i.ttc_c), issued_on: i.issued_on, payment: i.payment_id,
    link: i.kind === "credit" ? numberOf.get(i.credits!) ?? null : creditOf.get(i.id) ?? null, reason: i.reason,
  }));
  const live = invoices.filter((i) => i.kind === "invoice" && !i.link);
  const payables: Payable[] = (pays ?? [])
    .filter((p) => !p.voided_at && p.kind !== "refund" && p.state === "received" && !live.some((i) => i.payment === p.id))
    .map((p) => ({ id: p.id, label: t("{kind} de {amount}, {date}", { kind: t(PAY_KIND[p.kind as PayKind]), amount: formatMAD(p.amount_c), date: formatDay(p.received_on) }) }));
  const wholeOpen = !cancelled && live.length === 0;
  const lastDelivery = [...deliveries].reverse().find((d) => d.address);
  const prev = (lastBuyer?.buyer ?? null) as { name?: string; address?: string; ice?: string } | null;
  const buyer = {
    name: prev?.name ?? c.name,
    address: prev?.address ?? (lastDelivery ? [lastDelivery.address, lastDelivery.city].filter(Boolean).join(", ") : c.city ?? ""),
    ice: prev?.ice ?? "",
  };
  const reminder = c.phone
    ? `https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(paymentReminder({ lang: c.lang, client: c.name, atelier: b.name, number: o.number, left, depositLeft }))}`
    : null;

  const next = nextStep({ status, left, held, depositLeft, due: o.due_on, today, reviewAsk: !!reviewAsk && !reviewAsked });
  const stage = orderStage({ status, left, held, depositLeft, due: o.due_on, today, reviewAsk: false });
  const asked = (await searchParams).tab;
  const tab = pickTab(asked, next);
  const manager = can(me.role, "pricing.override");

  return (
    <div className="stack" data-order-page>
      <OrderHeader
        id={o.id} version={o.version} title={c.name} next={next} from={status} due={o.due_on ?? ""}
        delivering={deliveries.some((d) => d.status === "planned" || d.status === "out")}
        pay={{ left: Math.max(0, left), depositLeft, today, manager, paid }}
        reminder={cancelled ? null : reminder} review={reviewAsk} manager={manager && !cancelled}
        subtitle={<>
          {o.number}, {t("commandée le {date}", { date: formatDateTime(o.created_at) })}
          {o.quotes?.number && <>, {t("devis")} <Link className="link" href={`/admin/quotes/${o.quotes.number}`}>{o.quotes.number}</Link></>}
          {o.requests?.number && <>, {t("demande")} <Link className="link" href={`/admin/requests/${o.requests.number}`}>{o.requests.number}</Link></>}
          {o.due_on && !cancelled && <>, {t("promise pour le {date}", { date: formatDay(o.due_on) })}</>}
        </>}
        status={<span className="row">
          <span className={orderPill(status)} data-order-status={status}>{t(ORDER_STATUS[status])}</span>
          {!cancelled && (left <= 0 && held === 0 ? <span className="pill pill-ok" data-paid>{t("Payée")}</span>
            : held > 0 ? <span className="pill pill-brass">{t("Chez le coursier")}</span>
            : depositLeft > 0 ? <span className="pill pill-bad">{t("Acompte attendu")}</span> : null)}
        </span>}
      />

      {cancelled ? (
        <p className="alert alert-bad" role="note">
          <span>{t("Annulée le {date}", { date: formatDateTime(o.cancelled_at!) })} : {o.cancel_reason}{o.deposit_outcome ? `. ${t("Argent déjà payé : {what}.", { what: t(DEPOSIT_OUTCOME[o.deposit_outcome as DepositOutcome]).toLowerCase() })}` : "."}</span>
        </p>
      ) : (
        <StatusStepper steps={ORDER_STAGES.map((s) => ({ ...s, label: t(s.label) }))} current={stage.step!} finished={stage.finished} late={stage.late} />
      )}

      {/* the money is the one fact every tab needs: it stays above them */}
      <dl className="money" data-left={left}>
        <div><dt>{t("Prix convenu")}</dt><dd>{formatMAD(o.agreed_c)}</dd></div>
        <div><dt>{t("Payé")}</dt><dd data-paid-amount={paid}>{formatMAD(paid)}</dd></div>
        {held > 0 && <div><dt>{t("Chez le coursier")}</dt><dd>{formatMAD(held)}</dd></div>}
        <div className={left > 0 ? "money-left" : "money-left money-done"}><dt>{t("Reste à payer")}</dt><dd>{formatMAD(Math.max(0, left))}</dd></div>
      </dl>

      {/* tabs on the left, the order's standing facts once on the right (CON-131) */}
      <div className="detail-grid order-grid">
        <div className="stack">
          <OrderTabs active={tab} explicit={asked !== undefined} />

          {tab === "paiements" && (
            <section className="card stack" aria-labelledby="h-money" data-tab-panel="paiements">
              <h2 id="h-money" className="sr-only">{t("Paiements")}</h2>
              {o.deposit_c > 0 && !cancelled && (
                <p className="meta" data-deposit-state={depositLeft > 0 ? "due" : "paid"}>
                  {depositLeft > 0 ? t("Acompte demandé : {amount}, il en manque {missing}.", { amount: formatMAD(o.deposit_c), missing: formatMAD(depositLeft) }) : t("Acompte de {amount} reçu.", { amount: formatMAD(o.deposit_c) })}
                </p>
              )}
              {(!cancelled || (manager && paid > 0)) && (
                <PaymentBar id={o.id} left={cancelled ? 0 : left} depositLeft={cancelled ? 0 : depositLeft} today={today} manager={manager} paid={paid} reminder={cancelled ? null : reminder} />
              )}
              {!cancelled && (
                <PayLinks id={o.id} on={!!cmiConfig()} left={left} depositLeft={depositLeft} link={openLink}
                  phone={c.phone ? waDigits(c.phone) : null} msg={{ lang: c.lang, client: c.name, atelier: b.name, number: o.number }} />
              )}
              {pays && pays.length > 0 && (
                <ul className="list pays">
                  {pays.map((p) => (
                    <li key={p.id} data-payment={p.kind} className={p.voided_at ? "voided" : undefined}>
                      <div className="list-main">
                        <span className="who">
                          <strong>{p.kind === "refund" ? "−" : ""}{formatMAD(p.amount_c)} <span className="meta">{t(PAY_KIND[p.kind as PayKind])}</span></strong>
                          <span className="meta">
                            {t("{method}, le {date}, noté par {who}", { method: t(PAY_METHOD[p.method as PayMethod]), date: formatDay(p.received_on), who: by(p.created_by) })}
                            {p.passed_on ? `, ${t("remis à l'atelier le {date}", { date: formatDay(p.passed_on) })}` : ""}
                            {p.note ? `. ${p.note}` : ""}
                          </span>
                          {p.voided_at && <span className="meta">{t("Barré : {reason}", { reason: p.void_reason ?? "" })}
</span>}
                        </span>
                        <span className="row">
                          {p.state === "held_by_courier" && !p.voided_at && <span className="pill pill-brass">{t("Chez le coursier")}</span>}
                          {p.voided_at && <span className="pill pill-bad">{t("Barré")}</span>}
                        </span>
                      </div>
                      {!p.voided_at && (p.state === "held_by_courier" || (can(me.role, "pricing.override") && p.method !== "cmi")) && (
                        <div className="row">
                          {p.state === "held_by_courier" && <CourierPaidButton payment={p.id} today={today} />}
                          {can(me.role, "pricing.override") && p.method !== "cmi" && <VoidPayment payment={p.id} />}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {(!pays || pays.length === 0) && <p className="muted">{t("Aucun paiement noté pour l'instant.")}</p>}
            </section>
          )}

          {tab === "fabrication" && (
            <div className="stack" data-tab-panel="fabrication">
              {!cancelled && workItems.length > 0 && <WorkCard number={o.number} items={workItems} locked={delivered} />}
              {!cancelled && <MaterialsCard orderId={o.id} number={o.number} agreed={o.agreed_c} manager={can(me.role, "purchasing.read")} locked={delivered} />}
              {!cancelled && <PhotoCard orderId={o.id} number={o.number} photos={photos} steps={photoSteps} locked={false} />}
              {cancelled && <p className="muted">{t("La commande est annulée : rien à fabriquer.")}</p>}
            </div>
          )}

          {tab === "livraison" && (
            <div className="stack" data-tab-panel="livraison">
              {(!cancelled || deliveries.length > 0) ? (
                <DeliveryCard orderId={o.id} number={o.number} deliveries={deliveries} locked={cancelled} today={today}
                  mirrors={(items ?? []).filter((i) => i.kind === "item").map((i) => ({ id: i.id, label: i.label, qty: i.qty }))}
                  team={(team ?? []).map((t) => ({ id: t.id, name: t.full_name }))} city={c.city} left={Math.max(0, left)} />
              ) : <p className="muted">{t("La commande est annulée : rien à livrer.")}</p>}
              {delivered && (
                <GalleryCard orderId={o.id} number={o.number} ok={o.gallery_ok} by={o.gallery_ok_by as "client" | "team" | null}
                  at={o.gallery_ok_at ? formatDateTime(o.gallery_ok_at) : null} photos={galleryPhotos} />
              )}
            </div>
          )}

          {tab === "documents" && (
            <div className="stack" data-tab-panel="documents">
              <section className="card stack" aria-labelledby="h-items">
                <h2 id="h-items">{t("Ce qui est commandé")}</h2>
                <QuoteDoc lines={(items ?? []) as Line[]} total={o.agreed_c} deposit={o.deposit_c} />
                {o.lead_time && <p className="meta">{t("Délai annoncé : {time}", { time: o.lead_time })}</p>}
              </section>
              <InvoiceCard orderId={o.id} ready={!!ready} manager={can(me.role, "invoices.write")} invoices={invoices}
                payables={live.some((i) => !i.payment) ? [] : payables} whole={wholeOpen} buyer={buyer} pro={c.kind === "pro"}
                email={c.email} lang={c.lang} atelier={b.name} />
              {firstDelivered && (
                <AfterSalesCard orderId={o.id} deliveredOn={firstDelivered} today={today}
                  cases={(cases ?? []).map((k) => ({ number: k.number, kind: k.kind as CaseKind, status: k.status as CaseStatus, at: k.created_at }))} />
              )}
            </div>
          )}

          {tab === "historique" && (
            <section className="card" aria-labelledby="h-time" data-tab-panel="historique">
              <h2 id="h-time" className="sr-only">{t("Historique")}</h2>
              <ol className="timeline">
                {(events ?? []).map((e) => {
                  const Icon = ICON[e.kind as keyof typeof ICON] ?? StickyNote;
                  const m = (e.meta ?? {}) as Record<string, string | number | null>;
                  const amount = typeof m.amount_c === "number" ? formatMAD(m.amount_c) : "";
                  const client = m.by === "client";
                  const auto = m.auto === true as unknown;
                  // a label from lib, in the reader's language; an unknown key shows as stored
                  const lab = (map: Record<string, string>, k: unknown) => (map[String(k)] ? t(map[String(k)]) : String(k));
                  const kind = lab(PAY_KIND, m.kind).toLowerCase();
                  const what =
                    e.kind === "created" && client ? t("a accepté le devis {quote} sur son lien de suivi", { quote: String(m.quote) })
                    : e.kind === "created" ? (m.quote ? t("a créé la commande depuis le devis {quote}", { quote: String(m.quote) })
                      : m.shop_order ? (Number(m.web_unrecorded_c) > 0
                        ? t("a créé la commande depuis la commande web {ref} ; {amount} y avaient été notés à la main sans moyen ni date, à enregistrer ici", { ref: String(m.shop_order), amount: formatMAD(Number(m.web_unrecorded_c)) })
                        : t("a créé la commande depuis la commande web {ref}", { ref: String(m.shop_order) }))
                      : t("a créé la commande"))
                    : e.kind === "email" && auto ? t("a prévenu le client par e-mail : « {stage} »", { stage: lab(ORDER_STATUS, m.stage) })
                    : e.kind === "pay_link" && client ? t("a demandé à payer par carte : lien de {amount} ({kind})", { amount, kind })
                    : e.kind === "step" ? (m.done ? t("a fini « {step} » ({item})", { step: lab(STEP_LABEL, m.step), item: String(m.item) }) : t("a rouvert « {step} » ({item})", { step: lab(STEP_LABEL, m.step), item: String(m.item) }))
                    : e.kind === "photo" ? (m.delivery ? t("a ajouté une photo de la livraison") : t("a ajouté une photo de l'atelier"))
                    : e.kind === "delivery" ? deliveryText(t, m)
                    : e.kind === "status" ? t("l'a passée à « {stage} »", { stage: lab(ORDER_STATUS, m.to) })
                    : e.kind === "due" ? (m.to ? t("a promis la date du {date}", { date: formatDay(String(m.to)) }) : t("a retiré la date promise"))
                    : e.kind === "payment" && m.method !== "cmi" ? (m.kind === "refund" ? t("a noté un remboursement de {amount}", { amount }) : t("a noté {amount} ({kind}, {method})", { amount, kind, method: lab(PAY_METHOD, m.method).toLowerCase() }))
                    : e.kind === "payment" && m.method === "cmi" && m.web ? t(": paiement par carte de {amount} reçu sur la boutique ({kind}, commande web {ref})", { amount, kind, ref: String(m.oid) })
                    : e.kind === "payment" && m.method === "cmi" ? (m.late
                      ? t(": paiement par carte de {amount} reçu ({kind}, lien {link}), sur un lien annulé : à rembourser si besoin", { amount, kind, link: String(m.oid) })
                      : t(": paiement par carte de {amount} reçu ({kind}, lien {link})", { amount, kind, link: String(m.oid) }))
                    : e.kind === "pay_link" ? t("a fait un lien de paiement par carte de {amount} ({kind})", { amount, kind })
                    : e.kind === "pay_link_cancel" ? t("a annulé le lien de paiement de {amount}", { amount })
                    : e.kind === "payment_void" ? t("a barré un paiement de {amount}", { amount })
                    : e.kind === "courier_paid" ? t("a noté que le coursier a remis {amount}", { amount })
                    : e.kind === "price" ? t("a changé le prix : {from} devient {to}", { from: formatMAD(Number(m.from)), to: formatMAD(Number(m.to)) })
                    : e.kind === "invoice" ? t("a émis la facture {number} ({amount})", { number: String(m.number), amount: formatMAD(Number(m.ttc_c)) })
                    : e.kind === "credit_note" ? t("a annulé la facture {number} par l'avoir {credit}", { number: String(m.number), credit: String(m.credit_number) })
                    : e.kind === "cancel" ? t("a annulé la commande")
                    : e.kind === "note" && "gallery_ok" in m ? galleryText(t, m.gallery_ok as unknown === true, client, Number(m.removed) || 0)
                    : e.kind === "whatsapp" ? t("a écrit sur WhatsApp")
                    : e.kind === "call" ? t("a appelé")
                    : e.kind === "email" ? t("a envoyé un e-mail")
                    : t("a ajouté une note");
                  return (
                    <li key={e.id} data-event={e.kind}>
                      <span className="t-icon"><Icon aria-hidden="true" strokeWidth={1.75} /></span>
                      <span className="t-body">
                        <strong>{client ? t("Le client") : by(e.actor)}</strong> {what}
                        {e.body && !auto && <span className="message">{e.body}</span>}
                      </span>
                      <time className="meta" dateTime={e.at}>{formatDateTime(e.at)}</time>
                    </li>
                  );
                })}
              </ol>
              <OrderNoteForm id={o.id} />
            </section>
          )}
        </div>

        <OrderSide summary={[
          t("Client"), trackLink && !cancelled && t("lien de suivi"), delivered && t("avis"), !cancelled && t("étape"), manager && !cancelled && t("gérant"),
        ].filter(Boolean).join(", ")}>
          <section className="card stack" aria-labelledby="h-client">
            <div className="card-head">
              <h2 id="h-client">{t("Client")}</h2>
              <Link className="link" href={`/admin/clients/${c.id}`}>{t("Fiche")}</Link>
            </div>
            <dl className="facts facts-side">
              {c.phone && <div><dt>{t("Téléphone")}</dt><dd><a className="link" href={`tel:${c.phone}`}>{formatPhone(c.phone)}</a></dd></div>}
              {c.email && <div><dt>E-mail</dt><dd><a className="link" href={`mailto:${c.email}`}>{c.email}</a></dd></div>}
              {c.city && <div><dt>{t("Ville")}</dt><dd>{c.city}</dd></div>}
            </dl>
          </section>
          {trackLink && !cancelled && (
            <ClientLink link={trackLink} path={`/admin/orders/${o.number}`} manager={manager} orderId={o.id}
              whatsapp={c.phone && trackText ? `https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(trackText)}` : null} />
          )}
          {delivered && <ReviewCard id={o.id} review={(review as OrderReview | null) ?? null} ask={reviewAsk} asked={reviewAsked} />}
          {!cancelled && (
            <section className="card" aria-labelledby="h-step" id="suivi">
              <h2 id="h-step">{t("Suivi")}</h2>
              <StepForm id={o.id} version={o.version} status={o.status} due={o.due_on ?? ""} />
            </section>
          )}
          {manager && !cancelled && (
            <section className="card stack" aria-labelledby="h-manager" id="gerant">
              <h2 id="h-manager">{t("Gérant")}</h2>
              <ManagerForms id={o.id} version={o.version} agreed={o.agreed_c} paid={paid + held} />
            </section>
          )}
        </OrderSide>
      </div>
    </div>
  );
}

/** a delivery's step in the order's history */
function deliveryText(t: T, m: Record<string, string | number | null>): string {
  const how = m.mode === "courier" ? t("par {courier}", { courier: String(m.courier ?? t("coursier")) }) : t("en {van}", { van: t(MODE_LABEL.van).toLowerCase() });
  switch (m.to) {
    case "planned": return typeof m.on === "string" ? t("a prévu une livraison {how} le {date}", { how, date: formatDay(m.on) }) : t("a prévu une livraison {how}", { how });
    case "out": return m.mode === "courier" ? t("a remis le colis à {courier}", { courier: String(m.courier ?? t("un coursier")) }) : t("est parti livrer");
    case "delivered": return m.mode === "courier" ? t("a noté la réception par le client") : m.signed ? t("a livré, signature du client prise") : t("a livré");
    case "cancelled": return t("a annulé une livraison {how}", { how });
    default: return t("a changé une livraison");
  }
}

