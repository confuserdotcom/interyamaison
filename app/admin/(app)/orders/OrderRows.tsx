import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { PAYMENT_LABEL } from "@/lib/admin/orders";
import { formatPhone } from "@/lib/admin/phone";
import { formatDay } from "@/lib/admin/time";
import { formatMAD } from "@/lib/money";
import { type ListRow, webLeft, webPill, webStatusLabel } from "@/lib/orders/list";
import { ORDER_STATUS, orderPill } from "@/lib/quotes/labels";
import { waited } from "@/lib/requests/labels";
import { mad } from "@/lib/shop/order";
import { AllOrdersBox, OrderBox } from "./OrdersBulk";

// Order rows, shared by the Orders list and a client's page (CON-74), so an order reads the
// same wherever it shows: a table from `sm` up, cards on a phone.

/** state pills for one row, the same on the table and on the phone card */
export function Pills({ r }: { r: ListRow }) {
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
export function left(r: ListRow): string | null {
  if (r.kind === "web") {
    const n = webLeft(r.row);
    return n === null ? null : mad(n);
  }
  return r.row.status !== "cancelled" && r.row.left_c > 0 ? formatMAD(r.row.left_c) : null;
}
const clientOf = (r: ListRow) => (r.kind === "web" ? r.row.customer_name : r.row.client_name);
const phoneOf = (r: ListRow) => (r.kind === "web" ? r.row.phone : r.row.client_phone);
const dueOf = (r: ListRow) => (r.kind === "web" ? null : r.row.due_on);
/** a web order says where it came from and how it is paid: "Site · À la livraison" (CON-82) */
const siteOf = (r: ListRow) =>
  r.kind === "web" ? ["Site", PAYMENT_LABEL[r.row.payment_method] ?? r.row.payment_method].filter(Boolean).join(" · ") : null;
const cityOf = (r: ListRow) => (r.kind === "web" && r.row.city ? r.row.city : null);

/** a row that can be ticked to plan its delivery from the list (CON-124) */
export const plannable = (r: ListRow) => r.kind === "atelier" && r.row.status === "ready";

/**
 * The rows. `client` false drops the client column and names, for a page that is already
 * one client's. `select` adds a tick box to ready orders; the list wraps them in <OrdersBulk>.
 */
export function OrderRows({ items, now, caption, client = true, select = false }: { items: ListRow[]; now: Date; caption: string; client?: boolean; select?: boolean }) {
  return (
    <>
      <div className="dt-wrap">
        <table className="dt" data-orders-table>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {select && <th scope="col" className="w-10"><AllOrdersBox /><span className="sr-only">Sélection</span></th>}
              <th scope="col">Commande</th>
              {client && <th scope="col">Client</th>}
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
              const reach = [phone && formatPhone(phone), cityOf(r)].filter(Boolean).join(" · ");
              return (
                <tr key={r.key} data-order-row={r.number} data-source={r.kind}>
                  {select && <td>{r.kind === "atelier" && plannable(r) && <OrderBox id={r.row.id} />}</td>}
                  <td className="ref">
                    <a className="dt-main" href={r.href}>{r.number}</a>
                    {r.kind === "web" && <span className="sub" data-site>{siteOf(r)}</span>}
                  </td>
                  {client && <td className="main-cell">{clientOf(r)}{reach && <span className="sub">{reach}</span>}</td>}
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
            <li key={r.key} data-order={r.number} data-source={r.kind} className={select && plannable(r) ? "has-box" : undefined}>
              {select && r.kind === "atelier" && plannable(r) && <span className="row-box"><OrderBox id={r.row.id} /></span>}
              <Link href={r.href} className="inbox-row">
                <span className="inbox-top">
                  <strong>{client ? clientOf(r) : r.number}</strong>
                  <span className="age">{waited(r.created_at, now)}</span>
                </span>
                <span className="inbox-sub">
                  {client && <span>{r.number}</span>}
                  {r.kind === "web" && <span className="meta" data-site>{siteOf(r)}</span>}
                  <Pills r={r} />
                  {rest && <span className="meta">Reste {rest}</span>}
                  {due && <span className="meta">Promise le {formatDay(due)}</span>}
                  {client && phone && <span className="meta">{formatPhone(phone)}</span>}
                  {cityOf(r) && <span className="meta">{cityOf(r)}</span>}
                </span>
                <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
