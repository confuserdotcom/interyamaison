import { ChevronRight, Package, Search } from "lucide-react";
import Link from "next/link";
import { formatPhone } from "@/lib/admin/phone";
import { formatDay } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { formatMAD } from "@/lib/money";
import { ORDER_STATUS, ORDER_TABS, type OrderStatus, type OrderTab, isOrderTab, orderPill } from "@/lib/quotes/labels";
import { searchFilter, waited } from "@/lib/requests/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { TableKeys } from "../TableKeys";

export const metadata = { title: "Commandes" };

const PAGE = 30;
type Sp = { tab?: string; q?: string; page?: string };
const href = (cur: Sp, patch: Sp) => {
  const p = new URLSearchParams(Object.entries({ ...cur, page: undefined, ...patch }).filter(([, v]) => v) as [string, string][]);
  const s = p.toString();
  return `/admin/orders${s ? `?${s}` : ""}`;
};

export default async function Orders({ searchParams }: { searchParams: Promise<Sp> }) {
  await requireCan("sales.read");
  const sp = await searchParams;
  const tab: OrderTab = isOrderTab(sp.tab) ? sp.tab : "open";
  const page = Math.max(1, Math.min(100, Number(sp.page) || 1));
  const q = (sp.q ?? "").slice(0, 60);
  // the same search as the inbox, over order numbers instead of request numbers
  const filter = searchFilter(q);
  const sb = await supabaseServer();

  let list = sb.from("order_list")
    .select("id, number, status, agreed_c, left_c, held_c, due_on, created_at, client_name, client_phone")
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE);
  if (filter) list = list.or(filter);
  else {
    list = list.in("status", [...ORDER_TABS[tab].statuses]);
    if (tab === "unpaid") list = list.gt("left_c", 0);
  }
  const [{ data: rows, error }, open, unpaid] = await Promise.all([
    list,
    sb.from("orders").select("id", { count: "exact", head: true }).in("status", [...ORDER_TABS.open.statuses]),
    sb.from("order_list").select("id", { count: "exact", head: true }).in("status", [...ORDER_TABS.unpaid.statuses]).gt("left_c", 0),
  ]);
  const items = (rows ?? []).slice(0, PAGE);
  const more = (rows?.length ?? 0) > PAGE;
  const counts: Partial<Record<OrderTab, number>> = { open: open.count ?? 0, unpaid: unpaid.count ?? 0 };
  const now = new Date();

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Commandes</h1>
          <p className="meta">{counts.open ? `${counts.open} en cours` : "Aucune commande en cours"}{counts.unpaid ? `, ${counts.unpaid} à encaisser` : ""}</p>
        </div>
      </header>

      <form className="filters" role="search" action="/admin/orders">
        <label className="search">
          <span className="sr-only">Chercher une commande</span>
          <Search aria-hidden="true" strokeWidth={1.75} />
          <input type="search" name="q" defaultValue={q} placeholder="Nom, téléphone ou C-2026-…" autoComplete="off" enterKeyHint="search" />
        </label>
        {!filter && <input type="hidden" name="tab" value={tab} />}
      </form>

      {filter ? (
        <p className="meta" role="status">
          {items.length ? `Résultats pour « ${q} »` : `Aucune commande pour « ${q} ».`} <Link className="link" href={href(sp, { q: undefined })}>Effacer la recherche</Link>
        </p>
      ) : (
        <nav aria-label="État des commandes">
          <ul className="subnav tabs">
            {(Object.keys(ORDER_TABS) as OrderTab[]).map((t) => (
              <li key={t}>
                <Link href={href(sp, { tab: t === "open" ? undefined : t })} aria-current={t === tab ? "page" : undefined}>
                  {ORDER_TABS[t].label}{counts[t] ? <span className="count">{counts[t]}</span> : null}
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
          <Package aria-hidden="true" strokeWidth={1.75} />
          <span>{tab === "open" ? "Aucune commande en cours. Un devis accepté devient une commande ici." : "Aucune commande ici."}</span>
        </p>
      ) : items.length > 0 && (
        <>
        <div className="dt-wrap">
          <table className="dt" data-orders-table>
            <caption className="sr-only">Commandes, les plus récentes d&apos;abord</caption>
            <thead>
              <tr>
                <th scope="col">Commande</th>
                <th scope="col">Client</th>
                <th scope="col">État</th>
                <th scope="col" className="num">Reste</th>
                <th scope="col">Promise le</th>
                <th scope="col" className="num">Âge</th>
              </tr>
            </thead>
            <tbody>
              {items.map((o) => (
                <tr key={o.id} data-order-row={o.number}>
                  <td className="ref"><a className="dt-main" href={`/admin/orders/${o.number}`}>{o.number}</a></td>
                  <td className="main-cell">{o.client_name}{o.client_phone && <span className="sub">{formatPhone(o.client_phone)}</span>}</td>
                  <td>
                    <span className="pills">
                      <span className={orderPill(o.status as OrderStatus)}>{ORDER_STATUS[o.status as OrderStatus]}</span>
                      {o.held_c! > 0 && <span className="pill pill-brass">Chez le coursier</span>}
                      {o.status !== "cancelled" && o.left_c! === 0 && o.held_c! === 0 && <span className="pill pill-ok">Payée</span>}
                    </span>
                  </td>
                  <td className="num">{o.status !== "cancelled" && o.left_c! > 0 ? formatMAD(o.left_c!) : "—"}</td>
                  <td className="ref">{o.due_on ? formatDay(o.due_on) : "—"}</td>
                  <td className="num meta">{waited(o.created_at!, now)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="list inbox dt-cards">
          {items.map((o) => (
            <li key={o.id} data-order={o.number}>
              <Link href={`/admin/orders/${o.number}`} className="inbox-row">
                <span className="inbox-top">
                  <strong>{o.client_name}</strong>
                  <span className="age">{waited(o.created_at!, now)}</span>
                </span>
                <span className="inbox-sub">
                  <span>{o.number}</span>
                  <span className={orderPill(o.status as OrderStatus)}>{ORDER_STATUS[o.status as OrderStatus]}</span>
                  {o.status !== "cancelled" && (o.left_c! > 0 ? <span className="meta" data-left={o.left_c}>Reste {formatMAD(o.left_c!)}</span> : o.held_c! === 0 ? <span className="pill pill-ok">Payée</span> : null)}
                  {o.held_c! > 0 && <span className="pill pill-brass">Chez le coursier</span>}
                  {o.due_on && <span className="meta">Promise le {formatDay(o.due_on)}</span>}
                  {o.client_phone && <span className="meta">{formatPhone(o.client_phone)}</span>}
                </span>
                <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
              </Link>
            </li>
          ))}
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
