import { adminT } from "@/lib/admin/lang-server";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { waDigits } from "@/lib/admin/phone";
import { formatDateTime, formatDay, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { formatMAD } from "@/lib/money";
import { CHANNEL, QUOTE_STATUS, type Channel, type QuoteStatus, quotePill as pillClass } from "@/lib/quotes/labels";
import { type Line, totals } from "@/lib/quotes/lines";
import { quotePdfName } from "@/lib/pdf/names";
import { quoteMessage } from "@/lib/quotes/message";
import { supabaseServer } from "@/lib/supabase/server";
import { reviseQuote } from "../actions";
import { trackUrl } from "@/lib/track/messages";
import { ClientLink } from "../../ClientLink";
import { PdfButtons } from "../PdfButtons";
import { QuoteDoc } from "../QuoteDoc";
import { SentActions } from "./QuoteActions";
import { QuoteEditor, type SendInfo } from "./QuoteEditor";
import { StockCheck } from "./StockCheck";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Devis") };
}

export default async function QuotePage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ erreur?: string }> }) {
  const t = await adminT();
  const me = await requireCan("sales.read");
  const { number } = await params;
  const { erreur } = await searchParams;
  if (!/^DV-\d{4}-\d{4,}$/.test(number)) notFound();
  const sb = await supabaseServer();
  const { data: q } = await sb.from("quotes").select("*, clients(id, name, phone, email), requests(number)").eq("number", number).maybeSingle();
  if (!q || !q.clients) notFound();
  const c = q.clients;

  const [{ data: rows }, { data: older }, { data: newer }, { data: order }, b, { data: track }] = await Promise.all([
    sb.from("quote_lines").select("id, kind, label, detail, qty, unit_c, discount_c, design").eq("quote_id", q.id).order("position"),
    q.replaces ? sb.from("quotes").select("number").eq("id", q.replaces).maybeSingle() : Promise.resolve({ data: null }),
    sb.from("quotes").select("number, status").eq("replaces", q.id).maybeSingle(),
    q.status === "accepted" ? sb.from("orders").select("number").eq("quote_id", q.id).maybeSingle() : Promise.resolve({ data: null }),
    getBusiness(),
    sb.rpc("client_link_for", { p_quote: q.id, p_order: null as unknown as string }),
  ]);
  const lines = (rows ?? []) as Line[];
  const sum = totals(lines, q.deposit_pct);
  const tl = track?.[0];
  const trackLink = tl ? { id: tl.id, url: trackUrl(tl.token), expires_at: tl.expires_at, expired: !!tl.expires_at && tl.expires_at <= new Date().toISOString() } : null;
  const msg = quoteMessage({
    link: trackLink?.url ?? null,
    number: q.number, lang: q.lang, client: c.name, atelier: b.name, lines,
    depositPct: q.deposit_pct, leadTime: q.lead_time, validUntil: q.valid_until, note: q.note,
  });
  const expired = !!q.valid_until && q.valid_until < todayLocal();
  const send: SendInfo = {
    whatsapp: c.phone ? `https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(msg.text)}` : null,
    email: c.email, emailOn: !!emailSender(), subject: msg.subject, body: msg.text,
    pdf: { href: `/admin/quotes/${q.number}/pdf`, name: quotePdfName(q.number, q.lang) },
    blocked: !lines.length || sum.total === 0 ? t("Ajoutez au moins une ligne avec un prix, puis enregistrez.") : expired ? t("La date de validité est passée : changez-la, puis enregistrez.") : null,
  };
  const status = q.status as QuoteStatus;
  const back = q.requests?.number ? { href: `/admin/requests/${q.requests.number}`, label: q.requests.number } : { href: "/admin/quotes", label: t("Devis") };

  return (
    <>
      <Link href={back.href} className="back link-quiet"><ChevronLeft aria-hidden="true" strokeWidth={1.75} />{back.label}</Link>
      <header className="page-head">
        <div>
          <h1>{t("Devis pour {name}", { name: c.name })}</h1>
          <p className="meta">
            {t("{number}, créé le {date}", { number: q.number, date: formatDateTime(q.created_at) })}
            {q.sent_at && <>{t(", envoyé le {date}", { date: formatDateTime(q.sent_at) })} {q.sent_by ? `(${t(CHANNEL[q.sent_by as Channel])})` : ""}</>}
          </p>
        </div>
        <p className="row">
          <span className={pillClass(status)} data-quote-status={status}>{t(QUOTE_STATUS[status])}</span>
          {status === "sent" && expired && <span className="pill pill-bad">{t("Validité passée")}</span>}
        </p>
      </header>

      {erreur === "version" && <p className="alert alert-bad" role="alert">{t("La nouvelle version n'a pas été créée. Réessayez.")}</p>}
      {older && <p className="meta">{t("Nouvelle version de")} <Link className="link" href={`/admin/quotes/${older.number}`}>{older.number}</Link>.</p>}
      {newer && (
        <p className="alert alert-ok" role="note">
          <span>{t("Ce devis a une nouvelle version :")} <Link className="link" href={`/admin/quotes/${newer.number}`}>{newer.number}</Link> ({t(QUOTE_STATUS[newer.status as QuoteStatus]).toLowerCase()}).</span>
        </p>
      )}
      {order && (
        <p className="alert alert-ok" role="note">
          <span>{t("Accepté le {date} :", { date: formatDateTime(q.decided_at!) })} <Link className="link" href={`/admin/orders/${order.number}`}>{t("commande {number}", { number: order.number })}</Link>.</span>
        </p>
      )}
      {status === "declined" && (
        <p className="alert alert-bad" role="note"><span>{t("Refusé le {date}", { date: formatDateTime(q.decided_at!) })}{q.decline_reason ? ` : ${q.decline_reason}` : "."}</span></p>
      )}

      {status === "draft" ? (
        <>
        <QuoteEditor
          id={q.id} version={q.version} manager={can(me.role, "pricing.override")} lines={lines}
          conditions={{ valid_until: q.valid_until ?? "", lead_time: q.lead_time ?? "", deposit_pct: q.deposit_pct, note: q.note ?? "" }}
          send={send}
        />
        <StockCheck lines={lines} />
        </>
      ) : (
        <div className="detail-grid">
          <section className="card stack" aria-labelledby="h-doc">
            <h2 id="h-doc">{t("Le devis")}</h2>
            <QuoteDoc lines={lines} depositPct={q.deposit_pct} />
            <dl className="facts">
              {q.lead_time && <div><dt>{t("Délai")}</dt><dd>{q.lead_time}</dd></div>}
              {q.valid_until && <div><dt>{t("Valable jusqu'au")}</dt><dd>{formatDay(q.valid_until)}</dd></div>}
              {q.note && <div><dt>{t("Mot pour le client")}</dt><dd className="message">{q.note}</dd></div>}
            </dl>
            <PdfButtons href={send.pdf.href} name={send.pdf.name} />
          </section>
          <div className="stack">
            {status === "sent" && <StockCheck lines={lines} />}
            {status === "sent" && <SentActions id={q.id} version={q.version} total={sum.total} deposit={sum.deposit} send={send} />}
            {status === "declined" && !newer && <SentActionsDeclined id={q.id} />}
            {trackLink && !order && (status === "sent" || status === "declined") && (
              <ClientLink link={trackLink} path={`/admin/quotes/${q.number}`} manager={can(me.role, "pricing.override")} />
            )}
            <section className="card" aria-labelledby="h-client">
              <div className="card-head">
                <h2 id="h-client">{t("Client")}</h2>
                <Link className="link" href={`/admin/clients/${c.id}`}>{t("Fiche")}</Link>
              </div>
              <p>{c.name}</p>
              <p className="meta">{t("Total {amount}", { amount: formatMAD(sum.total) })}</p>

            </section>
          </div>
        </div>
      )}
    </>
  );
}

async function SentActionsDeclined({ id }: { id: string }) {
  const t = await adminT();
  return (

    <section className="card stack" aria-labelledby="h-again">
      <h2 id="h-again">{t("Proposer autre chose")}</h2>
      <form action={reviseQuote}>
        <input type="hidden" name="id" value={id} />
        <button className="btn btn-quiet" data-revise>{t("Faire une nouvelle version")}</button>
      </form>
    </section>
  );
}
