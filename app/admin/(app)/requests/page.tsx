import { ChevronRight, Inbox, Search } from "lucide-react";
import Link from "next/link";
import { formatPhone } from "@/lib/admin/phone";
import { requireCan } from "@/lib/auth/session";
import { SOURCE, STATUS, TABS, type Source, type Status, type Tab, isLate, isTab, searchFilter, waited } from "@/lib/requests/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { TableKeys } from "../TableKeys";
import { AutoSubmit } from "./AutoSubmit";

export const metadata = { title: "Demandes" };

const PAGE = 30;
type Search = { tab?: string; q?: string; source?: string; who?: string; page?: string };

/** the same list with one filter changed; empty values drop out of the link */
const href = (cur: Search, patch: Search) => {
  const p = new URLSearchParams(Object.entries({ ...cur, page: undefined, ...patch }).filter(([, v]) => v) as [string, string][]);
  const s = p.toString();
  return `/admin/requests${s ? `?${s}` : ""}`;
};

export default async function Requests({ searchParams }: { searchParams: Promise<Search> }) {
  const me = await requireCan("sales.read");
  const sp = await searchParams;
  const tab: Tab = isTab(sp.tab) ? sp.tab : "todo";
  const source = sp.source && sp.source in SOURCE ? (sp.source as Source) : undefined;
  const who = sp.who === "me" || sp.who === "none" ? sp.who : undefined;
  const page = Math.max(1, Math.min(100, Number(sp.page) || 1));
  const q = (sp.q ?? "").slice(0, 60);
  const filter = searchFilter(q);
  const sb = await supabaseServer();

  let list = sb.from("request_list")
    .select("id, number, status, source, topic, city, created_at, first_reply_at, duplicate, client_name, client_phone, assigned_to")
    // newest first, so what just came in is never on page 2; Today lists the longest-waiting
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE);
  // a search looks through everything, whatever the tab
  if (filter) list = list.or(filter);
  else list = list.in("status", [...TABS[tab].statuses]);
  if (source) list = list.eq("source", source);
  if (who === "me") list = list.eq("assigned_to", me.id);
  if (who === "none") list = list.is("assigned_to", null);

  const count = (statuses: readonly Status[]) =>
    sb.from("requests").select("id", { count: "exact", head: true }).in("status", [...statuses]);
  const [{ data: rows, error }, todo, fresh] = await Promise.all([list, count(TABS.todo.statuses), count(TABS.new.statuses)]);
  const items = (rows ?? []).slice(0, PAGE);
  const more = (rows?.length ?? 0) > PAGE;
  const counts: Partial<Record<Tab, number>> = { todo: todo.count ?? 0, new: fresh.count ?? 0 };
  const now = new Date();

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Demandes</h1>
          <p className="meta" data-todo-count={counts.todo}>
            {counts.new ? `${counts.new} sans réponse, ${counts.todo} à traiter` : counts.todo ? `${counts.todo} à traiter` : "Tout est traité"}
          </p>
        </div>
      </header>

      <form className="filters" role="search" action="/admin/requests">
        <label className="search">
          <span className="sr-only">Chercher une demande</span>
          <Search aria-hidden="true" strokeWidth={1.75} />
          <input type="search" name="q" defaultValue={q} placeholder="Nom, téléphone ou D-2026-…" autoComplete="off" enterKeyHint="search" />
        </label>
        {!filter && <input type="hidden" name="tab" value={tab} />}
        <div className="row">
          <label className="select-inline">
            <span className="sr-only">Origine</span>
            <AutoSubmit name="source" value={source ?? ""} options={[["", "Toutes origines"], ...Object.entries(SOURCE)]} />
          </label>
          <label className="select-inline">
            <span className="sr-only">Attribuées à</span>
            <AutoSubmit name="who" value={who ?? ""} options={[["", "Toute l'équipe"], ["me", "Mes demandes"], ["none", "Non attribuées"]]} />
          </label>
          <noscript><button className="btn btn-quiet btn-small">Filtrer</button></noscript>
        </div>
      </form>

      {filter ? (
        <p className="meta" role="status">
          {items.length ? `Résultats pour « ${q} »` : `Aucune demande pour « ${q} ».`} <Link className="link" href={href(sp, { q: undefined })}>Effacer la recherche</Link>
        </p>
      ) : (
        <nav aria-label="État des demandes">
          <ul className="subnav tabs">
            {(Object.keys(TABS) as Tab[]).map((t) => (
              <li key={t}>
                <Link href={href(sp, { tab: t === "todo" ? undefined : t })} aria-current={t === tab ? "page" : undefined}>
                  {TABS[t].label}{counts[t] ? <span className="count">{counts[t]}</span> : null}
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
          <Inbox aria-hidden="true" strokeWidth={1.75} />
          <span>{tab === "todo" ? "Aucune demande à traiter. Les demandes envoyées depuis le site arrivent ici." : "Aucune demande ici."}</span>
        </p>
      ) : items.length > 0 && (
        <>
        <div className="dt-wrap">
          <table className="dt" data-requests-table>
            <caption className="sr-only">Demandes, les plus récentes d&apos;abord</caption>
            <thead><tr>
              <th scope="col">Demande</th><th scope="col">Client</th><th scope="col">Source</th><th scope="col">Sujet</th>
              <th scope="col">Ville</th><th scope="col" className="num">Attente</th>
            </tr></thead>
            <tbody>
              {items.map((r) => {
                const unanswered = !r.first_reply_at && r.status === "new";
                const late = unanswered && isLate(r.created_at!, now);
                return (
                  <tr key={r.id} data-request-row={r.number}>
                    <td className="ref"><a className="dt-main" href={`/admin/requests/${r.number}`}>{r.number}</a></td>
                    <td className="main-cell">{unanswered && <span className="dot" aria-label="Sans réponse" role="img" />}{r.client_name}{r.client_phone && <span className="sub">{formatPhone(r.client_phone)}</span>}</td>
                    <td><span className="pills"><span className={r.source === "configurator" ? "pill pill-brass" : "pill"}>{SOURCE[r.source as Source]}</span>{(tab === "todo" || filter) && r.status !== "new" && <span className="pill">{STATUS[r.status!]}</span>}{r.duplicate && <span className="pill pill-bad">Doublon possible</span>}</span></td>
                    <td className="dt-clip">{r.topic ?? "—"}</td>
                    <td>{r.city ?? "—"}</td>
                    <td className={late ? "num late" : "num meta"}>{waited(r.created_at!, now)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="list inbox dt-cards">
          {items.map((r) => {
            const unanswered = !r.first_reply_at && r.status === "new";
            const late = unanswered && isLate(r.created_at!, now);
            return (
              <li key={r.id} data-request={r.number}>
                <Link href={`/admin/requests/${r.number}`} className="inbox-row">
                  <span className="inbox-top">
                    <strong>{unanswered && <span className="dot" aria-label="Sans réponse" role="img" />}{r.client_name}</strong>
                    <span className={late ? "age late" : "age"} title={late ? "Sans réponse depuis plus de 24 h" : undefined}>{waited(r.created_at!, now)}</span>
                  </span>
                  <span className="inbox-sub">
                    <span>{r.number}</span>
                    <span className={r.source === "configurator" ? "pill pill-brass" : "pill"}>{SOURCE[r.source as Source]}</span>
                    {(tab === "todo" || filter) && r.status !== "new" && <span className="pill">{STATUS[r.status!]}</span>}
                    {r.duplicate && <span className="pill pill-bad">Doublon possible</span>}
                    {r.client_phone && <span className="meta">{formatPhone(r.client_phone)}</span>}
                    {r.city && <span className="meta">{r.city}</span>}
                  </span>
                  {r.topic && <span className="inbox-topic">{r.topic}</span>}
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
