import { ChevronLeft, Plus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatPhone, waDigits } from "@/lib/admin/phone";
import { formatDateTime, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { getBusiness } from "@/lib/businessFacts";
import { formatMAD } from "@/lib/money";
import { ORDER_STATUS, QUOTE_STATUS, type OrderStatus, type QuoteStatus, orderPill, quotePill } from "@/lib/quotes/labels";
import { SOURCE, STATUS, type Source } from "@/lib/requests/labels";
import { newQuote } from "../../quotes/actions";
import { supabaseServer } from "@/lib/supabase/server";
import { addDays } from "@/lib/visits/plan";
import { loadVisits } from "../../visits/load";
import { VisitCard } from "../../visits/VisitCard";
import { BlockButton, ClientForm } from "./ClientForm";

export const metadata = { title: "Client" };

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ erreur?: string }> }) {
  await requireCan("sales.read");
  const { id } = await params;
  const { erreur } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sb = await supabaseServer();
  const [{ data: c }, { data: reqs }, { data: quotes }, { data: orders }, { data: team }, b] = await Promise.all([
    sb.from("clients").select("*").eq("id", id).maybeSingle(),
    sb.from("requests").select("number, created_at, status, source, topic").eq("client_id", id).order("created_at", { ascending: false }),
    sb.from("quotes").select("number, created_at, status, total_c").eq("client_id", id).order("created_at", { ascending: false }),
    sb.from("order_list").select("number, created_at, status, agreed_c, left_c").eq("client_id", id).order("created_at", { ascending: false }),
    sb.from("profiles").select("id, full_name, active").order("full_name"),
    getBusiness(),
  ]);
  if (!c) notFound();
  const now = new Date();
  const visits = await loadVisits({ client: c.id }, c, b, new Map((team ?? []).map((p) => [p.id, p.full_name])), now);

  return (
    <>
      <Link href="/admin/clients" className="back link-quiet"><ChevronLeft aria-hidden="true" strokeWidth={1.75} />Clients</Link>
      <header className="page-head">
        <div>
          <h1>{c.name}</h1>
          <p className="meta">Client depuis le {formatDateTime(c.created_at).slice(0, 10)}</p>
        </div>
        <p className="row">
          {c.kind === "pro" && <span className="pill pill-brass">Professionnel</span>}
          {c.blocked && <span className="pill pill-bad">Bloqué</span>}
        </p>
      </header>

      {erreur === "devis" && <p className="alert alert-bad" role="alert">Le devis n&apos;a pas été créé. Réessayez.</p>}

      <div className="detail-grid">
        <div className="stack">
          <section className="card stack" aria-labelledby="h-sales" data-client-sales>
            <h2 id="h-sales">Devis et commandes</h2>
            {orders?.length ? (
              <ul className="mini-list">
                {orders.map((o) => (
                  <li key={o.number}>
                    <Link className="link" href={`/admin/orders/${o.number}`}>{o.number}</Link>{" "}
                    <span className={orderPill(o.status as OrderStatus)}>{ORDER_STATUS[o.status as OrderStatus]}</span>{" "}
                    <span className="meta">{formatMAD(o.agreed_c!)}{o.status !== "cancelled" && o.left_c! > 0 ? `, reste ${formatMAD(o.left_c!)}` : ""}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {quotes?.length ? (
              <ul className="mini-list">
                {quotes.map((q) => (
                  <li key={q.number}>
                    <Link className="link" href={`/admin/quotes/${q.number}`}>{q.number}</Link>{" "}
                    <span className={quotePill(q.status as QuoteStatus)}>{QUOTE_STATUS[q.status as QuoteStatus]}</span>{" "}
                    <span className="meta">{formatMAD(q.total_c)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="muted">Pas encore de devis. Pour une vente au showroom, faites le devis ici.</p>}
            <form action={newQuote}>
              <input type="hidden" name="client" value={c.id} />
              <button className="btn btn-quiet" data-new-quote><Plus aria-hidden="true" strokeWidth={1.75} />Nouveau devis</button>
            </form>
          </section>
          <section className="card" aria-labelledby="h-reqs">
            <h2 id="h-reqs">Demandes</h2>
            {reqs?.length ? (
              <ul className="mini-list">
                {reqs.map((r) => (
                  <li key={r.number}>
                    <Link className="link" href={`/admin/requests/${r.number}`}>{r.number}</Link>{" "}
                    <span className="meta">{formatDateTime(r.created_at)}, {SOURCE[r.source as Source]}, {STATUS[r.status]}{r.topic ? `, ${r.topic}` : ""}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="muted">Aucune demande.</p>}
          </section>
          <VisitCard
            requestId={null} clientId={c.id} visits={visits} address={null} city={c.city}
            team={(team ?? []).filter((p) => p.active).map((p) => ({ id: p.id, name: p.full_name }))}
            tomorrow={addDays(todayLocal(now), 1)} locked={c.blocked}
          />
          <ClientForm
            id={c.id} version={c.version}
            values={{ name: c.name, email: c.email ?? "", city: c.city ?? "", kind: c.kind, lang: c.lang === "en" ? "en" : "fr", notes: c.notes ?? "" }}
          />
        </div>
        <div className="stack">
          <section className="card" aria-labelledby="h-reach">
            <h2 id="h-reach">Joindre</h2>
            <dl className="facts">
              {c.phone && <div><dt>Téléphone</dt><dd><a className="link" href={`tel:${c.phone}`}>{formatPhone(c.phone)}</a></dd></div>}
              {c.phone && <div><dt>WhatsApp</dt><dd><a className="link" href={`https://wa.me/${waDigits(c.phone)}`} target="_blank" rel="noopener">Ouvrir la conversation</a></dd></div>}
              {c.email && <div><dt>E-mail</dt><dd className="break"><a className="link" href={`mailto:${c.email}`}>{c.email}</a></dd></div>}
            </dl>
          </section>
          <section className="card" aria-labelledby="h-block">
            <h2 id="h-block">Indésirable</h2>
            <p className="muted">{c.blocked ? "Les demandes de ce client vont directement dans « Indésirables »." : "Bloquer ce client classe ses prochaines demandes dans « Indésirables », sans alerte."}</p>
            <BlockButton id={c.id} blocked={c.blocked} />
          </section>
        </div>
      </div>
    </>
  );
}
