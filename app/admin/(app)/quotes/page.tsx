import { adminT } from "@/lib/admin/lang-server";
import { ChevronRight, FileText, Search } from "lucide-react";
import Link from "next/link";
import { formatDay, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { formatMAD } from "@/lib/money";
import { QUOTE_STATUS, QUOTE_TABS, type QuoteStatus, type QuoteTab, isQuoteTab, quotePill } from "@/lib/quotes/labels";
import { searchFilter, waited } from "@/lib/requests/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { TableKeys } from "../TableKeys";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Devis") };
}

const PAGE = 30;
type Sp = { tab?: string; q?: string; page?: string };
const href = (cur: Sp, patch: Sp) => {
  const p = new URLSearchParams(Object.entries({ ...cur, page: undefined, ...patch }).filter(([, v]) => v) as [string, string][]);
  const s = p.toString();
  return `/admin/quotes${s ? `?${s}` : ""}`;
};

export default async function Quotes({ searchParams }: { searchParams: Promise<Sp> }) {
  await requireCan("sales.read");
  const sp = await searchParams;
  const tab: QuoteTab = isQuoteTab(sp.tab) ? sp.tab : "open";
  const page = Math.max(1, Math.min(100, Number(sp.page) || 1));
  const q = (sp.q ?? "").slice(0, 60);
  const filter = searchFilter(q);
  const sb = await supabaseServer();

  let list = sb.from("quote_list")
    .select("id, number, status, total_c, valid_until, sent_at, created_at, client_name")
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE);
  list = filter ? list.or(filter) : list.in("status", [...QUOTE_TABS[tab].statuses]);
  const [{ data: rows, error }, open] = await Promise.all([
    list,
    sb.from("quotes").select("id", { count: "exact", head: true }).in("status", [...QUOTE_TABS.open.statuses]),
  ]);
  const items = (rows ?? []).slice(0, PAGE);
  const more = (rows?.length ?? 0) > PAGE;
  const today = todayLocal();
  const now = new Date();

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Devis</h1>
          <p className="meta">{open.count ? `${open.count} en cours` : "Aucun devis en cours"}</p>
        </div>
      </header>

      <form className="filters" role="search" action="/admin/quotes">
        <label className="search">
          <span className="sr-only">Chercher un devis</span>
          <Search aria-hidden="true" strokeWidth={1.75} />
          <input type="search" name="q" defaultValue={q} placeholder="Nom, téléphone ou DV-2026-…" autoComplete="off" enterKeyHint="search" />
        </label>
        {!filter && <input type="hidden" name="tab" value={tab} />}
      </form>

      {filter ? (
        <p className="meta" role="status">
          {items.length ? `Résultats pour « ${q} »` : `Aucun devis pour « ${q} ».`} <Link className="link" href={href(sp, { q: undefined })}>Effacer la recherche</Link>
        </p>
      ) : (
        <nav aria-label="État des devis">
          <ul className="subnav tabs">
            {(Object.keys(QUOTE_TABS) as QuoteTab[]).map((t) => (
              <li key={t}>
                <Link href={href(sp, { tab: t === "open" ? undefined : t })} aria-current={t === tab ? "page" : undefined}>
                  {QUOTE_TABS[t].label}{t === "open" && open.count ? <span className="count">{open.count}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {error ? (
        <p className="alert alert-bad" role="alert">La liste n&apos;a pas pu être lue. Rechargez la page.</p>
      ) : items.length === 0 && !filter ? (
        <p className="card empty">
          <FileText aria-hidden="true" strokeWidth={1.75} />
          <span>{tab === "open" ? "Aucun devis en cours. Faites un devis depuis une demande ou une fiche client." : "Aucun devis ici."}</span>
        </p>
      ) : items.length > 0 && (
        <>
        <div className="dt-wrap">
          <table className="dt" data-quotes-table>
            <caption className="sr-only">Devis, les plus récents d&apos;abord</caption>
            <thead><tr>
              <th scope="col">Devis</th><th scope="col">Client</th><th scope="col">État</th>
              <th scope="col" className="num">Montant</th><th scope="col">Valable jusqu&apos;au</th><th scope="col" className="num">Âge</th>
            </tr></thead>
            <tbody>
              {items.map((d) => {
                const status = d.status as QuoteStatus;
                const expired = status === "sent" && !!d.valid_until && d.valid_until < today;
                return (
                  <tr key={d.id} data-quote-row={d.number}>
                    <td className="ref"><a className="dt-main" href={`/admin/quotes/${d.number}`}>{d.number}</a></td>
                    <td className="main-cell">{d.client_name}</td>
                    <td><span className="pills"><span className={quotePill(status)}>{QUOTE_STATUS[status]}</span>{expired && <span className="pill pill-bad">Validité passée</span>}</span></td>
                    <td className="num">{formatMAD(d.total_c!)}</td>
                    <td className="ref">{d.valid_until ? formatDay(d.valid_until) : "—"}</td>
                    <td className="num meta">{waited(d.sent_at ?? d.created_at!, now)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="list inbox dt-cards">
          {items.map((d) => {
            const status = d.status as QuoteStatus;
            const expired = status === "sent" && !!d.valid_until && d.valid_until < today;
            return (
              <li key={d.id} data-quote={d.number}>
                <Link href={`/admin/quotes/${d.number}`} className="inbox-row">
                  <span className="inbox-top">
                    <strong>{d.client_name}</strong>
                    <span className="age">{waited(d.sent_at ?? d.created_at!, now)}</span>
                  </span>
                  <span className="inbox-sub">
                    <span>{d.number}</span>
                    <span className={quotePill(status)}>{QUOTE_STATUS[status]}</span>
                    <span className="meta">{formatMAD(d.total_c!)}</span>
                    {expired && <span className="pill pill-bad">Validité passée</span>}
                    {status === "sent" && d.valid_until && !expired && <span className="meta">Valable jusqu&apos;au {formatDay(d.valid_until)}</span>}
                  </span>
                  <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </li>
            );
          })}
        </ul>
        <TableKeys />
        </>
      )}
      {(page > 1 || more) && (
        <nav className="pager" aria-label="Pages">
          {page > 1 && <Link className="btn btn-quiet btn-small" href={href(sp, { page: String(page - 1) })}>Page précédente</Link>}
          {more && <Link className="btn btn-quiet btn-small" href={href(sp, { page: String(page + 1) })}>Page suivante</Link>}
        </nav>
      )}
    </>
  );
}
