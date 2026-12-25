import { adminT } from "@/lib/admin/lang-server";
import Link from "next/link";
import AdminNotFound from "@/app/admin/(app)/not-found";
import { formatPhone, waDigits } from "@/lib/admin/phone";
import { formatDateTime, formatDay, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { CHANNEL, QUOTE_STATUS, type Channel, type QuoteStatus } from "@/lib/quotes/labels";
import { type Line, quoteSums, totals } from "@/lib/quotes/lines";
import { quotePdfName } from "@/lib/pdf/names";
import { quoteMessage } from "@/lib/quotes/message";
import { supabaseServer } from "@/lib/supabase/server";
import { RecordFact } from "@/components/admin/ui";
import { trackUrl } from "@/lib/track/messages";
import { QuoteDoc } from "../QuoteDoc";
import { SentQuoteRecord } from "./QuoteActions";
import { QuoteDraftRecord } from "./QuoteEditor";
import type { SendInfo } from "./send";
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
  if (!/^DV-\d{4}-\d{4,}$/.test(number)) return <AdminNotFound />;
  const sb = await supabaseServer();
  const { data: q } = await sb.from("quotes").select("*, clients(id, name, phone, email), requests(number)").eq("number", number).maybeSingle();
  if (!q || !q.clients) return <AdminNotFound />;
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
    phone: c.phone, email: c.email, emailOn: !!emailSender(), subject: msg.subject, body: msg.text,
    pdf: { href: `/admin/quotes/${q.number}/pdf`, name: quotePdfName(q.number, q.lang) },
    blocked: !lines.length || sum.total === 0 ? t("Ajoutez au moins une ligne avec un prix pour l'envoyer.") : expired ? t("La date de validité est passée : changez-la pour l'envoyer.") : null,
  };
  const status = q.status as QuoteStatus;
  const back = q.requests?.number ? { href: `/admin/requests/${q.requests.number}`, label: q.requests.number } : { href: "/admin/quotes", label: t("Devis") };
  const title = `${q.number} · ${c.name}`;
  const manager = can(me.role, "pricing.override");
  const meta = (
    <>
      {t("Créé le {date}", { date: formatDateTime(q.created_at) })}
      {q.sent_at && <>{t(", envoyé le {date}", { date: formatDateTime(q.sent_at) })} {q.sent_by ? `(${t(CHANNEL[q.sent_by as Channel])})` : ""}</>}
    </>
  );
  const notes = (
    <>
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
    </>
  );
  const client = (
    <>
      <RecordFact label={t("Client")}><Link className="link" href={`/admin/clients/${c.id}`}>{c.name}</Link></RecordFact>
      {c.phone && <RecordFact label={t("Téléphone")}><a className="link" href={`tel:${c.phone}`}>{formatPhone(c.phone)}</a></RecordFact>}
      {c.email && <RecordFact label="E-mail"><a className="link" href={`mailto:${c.email}`}>{c.email}</a></RecordFact>}
    </>
  );

  if (status === "draft") {
    return (
      <QuoteDraftRecord
        // another draft is another editor: nothing typed in one may land in the other
        key={q.id} id={q.id} number={q.number} version={q.version} manager={manager} lines={lines} sums={quoteSums(lines, q.deposit_pct)}
        conditions={{ valid_until: q.valid_until ?? "", lead_time: q.lead_time ?? "", deposit_pct: q.deposit_pct, note: q.note ?? "" }}
        send={send} back={back} title={title} meta={meta} notes={notes} facts={client} stock={<StockCheck lines={lines} />}
      />
    );
  }
  return (
    <SentQuoteRecord
      key={q.id} id={q.id} number={q.number} version={q.version} status={status} expired={expired} total={sum.total} deposit={sum.deposit} send={send}
      order={order?.number ?? null} newer={!!newer} manager={manager} back={back} title={title}
      link={trackLink && !order && (status === "sent" || status === "declined") ? trackLink : null}
      intro={<><p className="meta">{meta}</p>{notes}</>}
      facts={
        <>
          {q.valid_until && <RecordFact label={t("Valable jusqu'au")}>{formatDay(q.valid_until)}</RecordFact>}
          {q.lead_time && <RecordFact label={t("Délai")}>{q.lead_time}</RecordFact>}
          {client}
          {trackLink && !trackLink.expired && !order && (status === "sent" || status === "declined") && (
            <RecordFact label={t("Lien de suivi")}><a className="link" href={trackLink.url} target="_blank" rel="noopener noreferrer" data-quote-track>{t("Voir comme le client")}</a></RecordFact>
          )}
        </>
      }
    >
      <section className="card stack" aria-labelledby="h-doc">
        <h2 id="h-doc">{t("Le devis")}</h2>
        <QuoteDoc lines={lines} depositPct={q.deposit_pct} />
        {q.note && <dl className="facts"><div><dt>{t("Mot pour le client")}</dt><dd className="message">{q.note}</dd></div></dl>}
      </section>
      {status === "sent" && <StockCheck lines={lines} />}
    </SentQuoteRecord>
  );
}
