import { ChevronRight, Package, Search } from "lucide-react";
import Link from "next/link";
import { formatPhone } from "@/lib/admin/phone";
import { formatDay } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { formatMAD } from "@/lib/money";
import {
  type AtelierRow, type ListRow, STAGES, type Stage, WEB_UNPAID_PAYMENTS, type WebRow,
  atelierStatuses, mergePage, stageOf, webLeft, webPill, webSearchFilter, webStatusLabel, webStatuses,
} from "@/lib/orders/list";
import { ORDER_STATUS, orderPill } from "@/lib/quotes/labels";
import { searchFilter, waited } from "@/lib/requests/labels";
import { mad } from "@/lib/shop/order";
import { supabaseServer } from "@/lib/supabase/server";
import { TableKeys } from "../TableKeys";

export const metadata = { title: "Commandes" };

const PAGE = 30;
type Sp = { stage?: string; tab?: string; q?: string; page?: string };
// `tab` is the old name of `stage`: read, never written back
const href = (cur: Sp, patch: Sp) => {
  const p = new URLSearchParams(Object.entries({ ...cur, tab: undefined, page: undefined, ...patch }).filter(([, v]) => v) as [string, string][]);
  const s = p.toString();
  return `/admin/orders${s ? `?${s}` : ""}`;
};
const ATELIER_COLS = "id, number, status, left_c, held_c, due_on, created_at, client_name, client_phone";
// `orders(id)` is the atelier order a web order was turned into (CON-24). Such a web order is
// left out with `.is("orders", null)`: it is listed once, as that atelier order.
const WEB_COLS = "ref, status, payment_status, total, paid, created_at, customer_name, phone, city, has_estimate, orders(id)";

/** state pills for one row, the same on the table and on the phone card */
function Pills({ r }: { r: ListRow }) {
  if (r.kind === "web") {
    const o = r.row;
    return (
      <>
        <span className={webPill(o.status)}>{webStatusLabel(o.status)}</span>
        {o.has_estimate && <span className="pill">Prix à confirmer</span>}
        {o.status !== "cancelled" && o.payment_status === "paid" && <span className="pill pill-ok">Payée</span>}
      </>
    );
  }
  const o = r.row;
  return (
    <>
      <span className={orderPill(o.status)}>{ORDER_STATUS[o.status]}</span>
      {o.held_c > 0 && <span className="pill pill-brass">Chez le coursier</span>}
      {o.status !== "cancelled" && o.left_c === 0 && o.held_c === 0 && <span className="pill pill-ok">Payée</span>}
    </>
  );
}
/** what is left to collect, or null */
function left(r: ListRow): string | null {
  if (r.kind === "web") {
    const n = webLeft(r.row);
    return n === null ? null : mad(n);
  }
  return r.row.status !== "cancelled" && r.row.left_c > 0 ? formatMAD(r.row.left_c) : null;
}
const clientOf = (r: ListRow) => (r.kind === "web" ? r.row.customer_name : r.row.client_name);
const phoneOf = (r: ListRow) => (r.kind === "web" ? r.row.phone : r.row.client_phone);
const dueOf = (r: ListRow) => (r.kind === "web" ? null : r.row.due_on);

// One list for every order (CON-42): atelier orders (from an accepted quote) and web orders
// (bought on the site), on the same stages, newest first.
export default async function Orders({ searchParams }: { searchParams: Promise<Sp> }) {
  await requireCan("sales.read");
  const sp = await searchParams;
  const stage: Stage = stageOf(sp);
  // each page reads page × 30 rows from both tables, so pages stop at 30 (900 orders back)
  const page = Math.max(1, Math.min(30, Number(sp.page) || 1));
  const q = (sp.q ?? "").slice(0, 60);
  // the same search as the inbox, over order numbers and web references
  const filter = searchFilter(q);
  const webFilter = webSearchFilter(q);
  const sb = await supabaseServer();
  const upto = page * PAGE; // `range` is inclusive, so one row more than the page: that row says "next page"

  let atelier = sb.from("order_list").select(ATELIER_COLS).order("created_at", { ascending: false }).range(0, upto);
  let web = sb.from("shop_orders").select(WEB_COLS).is("orders", null).order("created_at", { ascending: false }).range(0, upto);
  if (filter && webFilter) {
    atelier = atelier.or(filter);
    web = web.or(webFilter);
  } else {
    atelier = atelier.in("status", [...atelierStatuses(stage)]);
    web = web.in("status", [...webStatuses(stage)]);
    if (stage === "unpaid") {
      atelier = atelier.gt("left_c", 0);
      web = web.in("payment_status", [...WEB_UNPAID_PAYMENTS]);
    }
  }
  const head = { count: "exact" as const, head: true };
  const webCount = () => sb.from("shop_orders").select("ref, orders(id)", head).is("orders", null);
  const none = Promise.resolve({ data: [] as AtelierRow[], error: null });
  const [a, w, openA, openW, confirmW, unpaidA, unpaidW] = await Promise.all([
    // nothing on the atelier side is ever "to confirm": skip that read
    filter || atelierStatuses(stage).length ? atelier : none,
    web,
    sb.from("orders").select("id", head).in("status", [...atelierStatuses("open")]),
    webCount().in("status", [...webStatuses("open")]),
    webCount().in("status", [...webStatuses("confirm")]),
    sb.from("order_list").select("id", head).in("status", [...atelierStatuses("unpaid")]).gt("left_c", 0),
    webCount().in("status", [...webStatuses("unpaid")]).in("payment_status", [...WEB_UNPAID_PAYMENTS]),
  ]);
  const error = a.error ?? w.error;
  const { items, more } = mergePage((a.data ?? []) as AtelierRow[], (w.data ?? []) as unknown as WebRow[], page, PAGE);
  const counts: Partial<Record<Stage, number>> = {
    open: (openA.count ?? 0) + (openW.count ?? 0),
    confirm: confirmW.count ?? 0,
    unpaid: (unpaidA.count ?? 0) + (unpaidW.count ?? 0),
  };
  const now = new Date();
  const meta = [
    counts.open ? `${counts.open} en cours` : "Aucune commande en cours",
    counts.confirm ? `${counts.confirm} à confirmer` : "",
    counts.unpaid ? `${counts.unpaid} à encaisser` : "",
  ].filter(Boolean).join(", ");

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Commandes</h1>
          <p className="meta">{meta}</p>
        </div>
      </header>

      <form className="filters" role="search" action="/admin/orders">
        <label className="search">
          <span className="sr-only">Chercher une commande</span>
          <Search aria-hidden="true" strokeWidth={1.75} />
          <input type="search" name="q" defaultValue={q} placeholder="Nom, téléphone, C-2026-… ou référence web" autoComplete="off" enterKeyHint="search" />
        </label>
        {!filter && stage !== "open" && <input type="hidden" name="stage" value={stage} />}
      </form>

      {filter ? (
        <p className="meta" role="status">
          {items.length ? `Résultats pour « ${q} »` : `Aucune commande pour « ${q} ».`} <Link className="link" href={href(sp, { q: undefined })}>Effacer la recherche</Link>
        </p>
      ) : (
        <nav aria-label="Étape des commandes">
          <ul className="subnav tabs">
            {(Object.keys(STAGES) as Stage[]).map((t) => (
              <li key={t}>
                <Link href={href(sp, { stage: t === "open" ? undefined : t })} aria-current={t === stage ? "page" : undefined} data-stage={t}>
                  {STAGES[t].label}{counts[t] ? <span className="count">{counts[t]}</span> : null}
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
          <span>
            {stage === "open" ? "Aucune commande en cours. Un devis accepté ou un achat sur le site arrive ici."
              : stage === "confirm" ? "Aucune commande du site à confirmer."
              : "Aucune commande ici."}
          </span>
        </p>
      ) : items.length > 0 && (
        <>
        <div className="dt-wrap">
          <table className="dt" data-orders-table>
            <caption className="sr-only">Commandes de l&apos;atelier et du site, les plus récentes d&apos;abord</caption>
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
              {items.map((r) => {
                const phone = phoneOf(r);
                const due = dueOf(r);
                return (
                  <tr key={r.key} data-order-row={r.number} data-source={r.kind}>
                    <td className="ref">
                      <a className="dt-main" href={r.href}>{r.number}</a>
                      {r.kind === "web" && <span className="sub">Site</span>}
                    </td>
                    <td className="main-cell">{clientOf(r)}{phone && <span className="sub">{formatPhone(phone)}</span>}</td>
                    <td><span className="pills"><Pills r={r} /></span></td>
                    <td className="num">{left(r) ?? "—"}</td>
                    <td className="ref">{due ? formatDay(due) : "—"}</td>
                    <td className="num meta">{waited(r.created_at, now)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="list inbox dt-cards">
          {items.map((r) => {
            const phone = phoneOf(r);
            const due = dueOf(r);
            const rest = left(r);
            return (
              <li key={r.key} data-order={r.number} data-source={r.kind}>
                <Link href={r.href} className="inbox-row">
                  <span className="inbox-top">
                    <strong>{clientOf(r)}</strong>
                    <span className="age">{waited(r.created_at, now)}</span>
                  </span>
                  <span className="inbox-sub">
                    <span>{r.number}</span>
                    {r.kind === "web" && <span className="meta">Site</span>}
                    <Pills r={r} />
                    {rest && <span className="meta">Reste {rest}</span>}
                    {due && <span className="meta">Promise le {formatDay(due)}</span>}
                    {phone && <span className="meta">{formatPhone(phone)}</span>}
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
          {more && page < 30 && <Link className="btn btn-quiet btn-small" href={href(sp, { page: String(page + 1) })}>Page suivante</Link>}
        </nav>
      )}
    </>
  );
}
