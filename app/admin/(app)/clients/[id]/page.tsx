import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";
import { Banknote, CalendarPlus, FileText, Mail, MessageCircle, MessageSquareReply, Package, PackageCheck, PencilLine, Phone, Plus, Send } from "lucide-react";
import Link from "next/link";
import AdminNotFound from "@/app/admin/(app)/not-found";
import type { ReactNode } from "react";
import { ActionMenu, type ActionMenuItem } from "@/components/admin/ui/ActionMenu";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { StickyAction } from "@/components/admin/ui/StickyAction";
import { formatPhone, phoneLike, toE164, waDigits } from "@/lib/admin/phone";
import { formatDateTime, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { getBusiness } from "@/lib/businessFacts";
import { type ClientFacts, type ClientNext, type SectionKey, clientNext, rankSections } from "@/lib/clients/next";
import { formatMAD } from "@/lib/money";
import { ATELIER_COLS, type AtelierRow, type ListRow, WEB_COLS, type WebRow, fromAtelier, fromWeb, webLeftC } from "@/lib/orders/list";
import { QUOTE_STATUS, type QuoteStatus, quotePill } from "@/lib/quotes/labels";
import { SOURCE, STATUS, type Source } from "@/lib/requests/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { addDays } from "@/lib/visits/plan";
import { OrderRows } from "../../orders/OrderRows";
import { newQuote } from "../../quotes/actions";
import { loadVisits } from "../../visits/load";
import { VisitCard } from "../../visits/VisitCard";
import { BlockButton, ClientForm } from "./ClientForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Client") };
}

const icon = (I: typeof Plus) => <I aria-hidden="true" strokeWidth={1.75} />;

/** the header's one button for each next step (lib/clients/next.ts) */
const NEXT: Record<Exclude<ClientNext["kind"], "new-quote">, { label: string; icon: typeof Plus }> = {
  reply: { label: fr("Répondre à {n}"), icon: MessageSquareReply },
  confirm: { label: fr("Confirmer {n}"), icon: PackageCheck },
  "finish-quote": { label: fr("Finir le devis {n}"), icon: FileText },
  collect: { label: fr("Encaisser {n}"), icon: Banknote },
  chase: { label: fr("Relancer le devis {n}"), icon: Send },
  follow: { label: fr("Suivre {n}"), icon: Package },
};

const EMPTY: Record<SectionKey, string> = { orders: fr("aucune commande"), quotes: fr("aucun devis"), requests: fr("aucune demande"), visits: fr("aucun rendez-vous") };

/**
 * A client (CON-74): who they are, the ONE thing to do for them next, then their work ranked by
 * what needs attention (lib/clients/next.ts) instead of equal cards. Orders list atelier and web
 * orders with the same rows as the Orders list; a web order has no client id, so it is found by phone.
 */
export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ erreur?: string }> }) {
  const t = await adminT();
  await requireCan("sales.read");
  const { id } = await params;
  const { erreur } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <AdminNotFound />;
  const sb = await supabaseServer();
  const [{ data: c }, { data: reqs }, { data: quotes }, { data: atelier }, { data: team }, b] = await Promise.all([
    sb.from("clients").select("*").eq("id", id).maybeSingle(),
    sb.from("requests").select("number, created_at, status, source, topic").eq("client_id", id).order("created_at", { ascending: false }),
    sb.from("quotes").select("number, created_at, status, total_c").eq("client_id", id).order("created_at", { ascending: false }),
    sb.from("order_list").select(ATELIER_COLS).eq("client_id", id).order("created_at", { ascending: false }),
    sb.from("profiles").select("id, full_name, active").order("full_name"),
    getBusiness(),
  ]);
  if (!c) return <AdminNotFound />;
  const now = new Date();
  const phone = c.phone ? toE164(c.phone) : null;
  const like = phone ? phoneLike(phone) : null;
  // the shop's form keeps the phone as typed: a loose `ilike` narrows, `toE164` decides.
  // A web order already turned into atelier work is listed once, as that order.
  const [visits, { data: web }] = await Promise.all([
    loadVisits({ client: c.id }, c, b, new Map((team ?? []).map((p) => [p.id, p.full_name])), now),
    like
      ? sb.from("shop_orders").select(WEB_COLS).is("orders", null).ilike("phone", like).order("created_at", { ascending: false }).limit(100)
      : Promise.resolve({ data: [] as unknown[] }),
  ]);
  const orders: ListRow[] = [
    ...((atelier ?? []) as AtelierRow[]).map(fromAtelier),
    ...((web ?? []) as unknown as WebRow[]).filter((w) => toE164(w.phone) === phone).map(fromWeb),
  ].sort((x, y) => y.created_at.localeCompare(x.created_at));

  const facts: ClientFacts = {
    blocked: c.blocked,
    requests: (reqs ?? []).map((r) => ({ number: r.number, status: r.status, at: r.created_at })),
    quotes: (quotes ?? []).map((q) => ({ number: q.number, status: q.status as QuoteStatus, at: q.created_at })),
    orders: orders.map((o) => ({
      kind: o.kind, number: o.number, href: o.href, status: o.row.status, at: o.created_at,
      left: o.kind === "web" ? webLeftC(o.row) !== null : o.row.status !== "cancelled" && o.row.left_c > 0,
    })),
    upcomingVisits: visits.filter((v) => v.status === "planned").length,
  };
  const next = clientNext(facts, now);
  const ranked = rankSections(facts, next);

  const primary = !next ? null : next.kind === "new-quote" ? (
    <form action={newQuote}>
      <input type="hidden" name="client" value={c.id} />
      <button className="btn" data-next="new-quote">{icon(Plus)}{t("Nouveau devis")}</button>
    </form>
  ) : (
    <Link className="btn" href={next.href} data-next={next.kind}>{icon(NEXT[next.kind].icon)}{t(NEXT[next.kind].label, { n: next.number })}</Link>
  );

  const items: ActionMenuItem[] = [];
  if (phone) {
    items.push({ id: "wa", label: t("Écrire sur WhatsApp"), icon: icon(MessageCircle), href: `https://wa.me/${waDigits(phone)}` });
    items.push({ id: "tel", label: t("Appeler le {phone}", { phone: formatPhone(phone) }), icon: icon(Phone), href: `tel:${phone}` });
  }
  if (c.email) items.push({ id: "mail", label: t("Envoyer un e-mail"), icon: icon(Mail), href: `mailto:${c.email}` });
  if (items.length) items.push({ type: "divider" });
  if (!c.blocked) items.push({ id: "visit", label: t("Prendre un rendez-vous"), icon: icon(CalendarPlus), href: "#visite" });
  items.push({ id: "card", label: t("Modifier la fiche"), icon: icon(PencilLine), href: "#fiche" });

  const section: Record<SectionKey, ReactNode> = {
    orders: (
      <section className="card stack" aria-labelledby="h-orders" data-client-sales data-section="orders">
        <h2 id="h-orders">{t("Commandes")}<span className="count">{orders.length}</span></h2>
        <OrderRows items={orders} now={now} client={false} caption={t("Commandes de {name}, de l'atelier et du site, les plus récentes d'abord", { name: c.name })} />
      </section>
    ),
    quotes: (
      <section className="card stack" aria-labelledby="h-quotes" data-section="quotes">
        <div className="card-head">
          <h2 id="h-quotes">{t("Devis")}{quotes?.length ? <span className="count">{quotes.length}</span> : null}</h2>
          {/* the header's button already is "Nouveau devis" when that is the next step */}
          {next?.kind !== "new-quote" && (
            <form action={newQuote}>
              <input type="hidden" name="client" value={c.id} />
              <button className="btn btn-quiet btn-small" data-new-quote>{icon(Plus)}{t("Nouveau devis")}</button>
            </form>
          )}
        </div>
        {quotes?.length ? (
          <ul className="mini-list">
            {quotes.map((q) => (
              <li key={q.number}>
                <Link className="link" href={`/admin/quotes/${q.number}`}>{q.number}</Link>{" "}
                <span className={quotePill(q.status as QuoteStatus)}>{t(QUOTE_STATUS[q.status as QuoteStatus])}</span>{" "}
                <span className="meta">{formatMAD(q.total_c)}, {formatDateTime(q.created_at).slice(0, 10)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="muted">{t("Pas encore de devis. Pour une vente au showroom, faites le devis ici.")}</p>}
      </section>
    ),
    requests: (
      <section className="card stack" aria-labelledby="h-reqs" data-section="requests">
        <h2 id="h-reqs">{t("Demandes")}<span className="count">{reqs?.length ?? 0}</span></h2>
        <ul className="mini-list">
          {(reqs ?? []).map((r) => (
            <li key={r.number}>
              <Link className="link" href={`/admin/requests/${r.number}`}>{r.number}</Link>{" "}
              <span className="meta">{formatDateTime(r.created_at)}, {t(SOURCE[r.source as Source])}, {t(STATUS[r.status])}{r.topic ? `, ${r.topic}` : ""}</span>
            </li>
          ))}
        </ul>
      </section>
    ),
    visits: (
      <VisitCard
        requestId={null} clientId={c.id} visits={visits} address={null} city={c.city}
        team={(team ?? []).filter((p) => p.active).map((p) => ({ id: p.id, name: p.full_name }))}
        tomorrow={addDays(todayLocal(now), 1)} locked={c.blocked}
      />
    ),
  };
  // Empty orders and requests fold into one quiet line. Quotes stay when they hold the
  // "Nouveau devis" button; visits always stay, since the card is where one is booked.
  const folds = (k: SectionKey, empty: boolean) => empty && (k === "orders" || k === "requests" || (k === "quotes" && next?.kind === "new-quote"));
  const shown = ranked.filter((s) => !folds(s.key, s.empty));
  const folded = ranked.filter((s) => folds(s.key, s.empty)).map((s) => t(EMPTY[s.key]));

  return (
    <>
      <PageHeader
        crumbs={[{ label: t("Clients"), href: "/admin/clients" }]} title={c.name}
        status={<>
          {c.kind === "pro" && <span className="pill pill-brass">{t("Professionnel")}</span>}
          {c.blocked && <span className="pill pill-bad">{t("Bloqué")}</span>}
        </>}
        subtitle={[c.city, t("client depuis le {date}", { date: formatDateTime(c.created_at).slice(0, 10) })
].filter(Boolean).join(", ")}
        primary={primary} more={<ActionMenu items={items} />} stickyOnPhone
      />
      <StickyAction>{primary}<ActionMenu items={items} /></StickyAction>

      {erreur === "devis" && <p className="alert alert-bad" role="alert">{t("Le devis n'a pas été créé. Réessayez.")}</p>}

      <div className="detail-grid">
        <div className="stack" data-ranked={shown.map((s) => s.key).join(" ")}>
          {shown.map((s) => <div key={s.key} data-live={s.live || undefined}>{section[s.key]}</div>)}
          {folded.length > 0 && <p className="muted" data-folded>{folded.join(", ").replace(/^./, (x) => x.toUpperCase())}.</p>}
          <div id="fiche">
            <ClientForm
              id={c.id} version={c.version}
              values={{ name: c.name, email: c.email ?? "", city: c.city ?? "", kind: c.kind, lang: c.lang === "en" ? "en" : "fr", notes: c.notes ?? "" }}
            />
          </div>
        </div>
        <div className="stack">
          <section className="card" aria-labelledby="h-reach">
            <h2 id="h-reach">{t("Joindre")}</h2>
            <dl className="facts facts-side">
              {phone && <div><dt>{t("Téléphone")}</dt><dd><a className="link" href={`tel:${phone}`}>{formatPhone(phone)}</a></dd></div>}
              {phone && <div><dt>WhatsApp</dt><dd><a className="link" href={`https://wa.me/${waDigits(phone)}`} target="_blank" rel="noopener">{t("Ouvrir la conversation")}</a></dd></div>}
              {c.email && <div><dt>E-mail</dt><dd className="break"><a className="link" href={`mailto:${c.email}`}>{c.email}</a></dd></div>}
              {!phone && !c.email && <div><dt>{t("Contact")}</dt><dd className="muted">{t("Ni téléphone ni e-mail.")}</dd></div>}
            </dl>
          </section>
          <section className="card stack" aria-labelledby="h-block" id="indesirable">
            <h2 id="h-block">{t("Indésirable")}</h2>
            <p className="muted">{c.blocked ? t("Les demandes de ce client vont directement dans « Indésirables ».") : t("Bloquer ce client classe ses prochaines demandes dans « Indésirables », sans alerte.")}</p>
            <BlockButton id={c.id} blocked={c.blocked} />
          </section>
        </div>
      </div>
    </>
  );
}
