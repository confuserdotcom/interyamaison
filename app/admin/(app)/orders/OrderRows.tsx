import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { PAYMENT_LABEL } from "@/lib/admin/orders";
import { formatPhone } from "@/lib/admin/phone";
import { formatDay } from "@/lib/admin/time";
import { formatMAD } from "@/lib/money";
import { adminT } from "@/lib/admin/lang-server";
import type { T } from "@/lib/admin/i18n";
import { type ListRow, webLeft, webPill, webStatusLabel } from "@/lib/orders/list";
import { ORDER_STATUS, orderPill } from "@/lib/quotes/labels";
import { waited } from "@/lib/requests/labels";
import { mad } from "@/lib/shop/order";

// A client's orders on their page (CON-74): a table from `sm` up, cards on a phone. The Orders
// list itself is a view (`OrdersView.tsx`, CON-133); the pills and amounts here read the same.

/** state pills for one row, the same on the table and on the phone card */
export function Pills({ r, t }: { r: ListRow; t: T }) {
  if (r.kind === "web") {
    const o = r.row;
    return (
      <>
        <span className={webPill(o.status)}>{t(webStatusLabel(o.status))}</span>
        {o.has_estimate && <span className="pill">{t("Prix à confirmer")}</span>}
        {o.status !== "cancelled" && o.payment_status === "paid" && <span className="pill pill-ok">{t("Payée")}</span>}
      </>
    );
  }
  const o = r.row;
  return (
    <>
      <span className={orderPill(o.status)}>{t(ORDER_STATUS[o.status])}</span>
      {o.held_c > 0 && <span className="pill pill-brass">{t("Chez le coursier")}</span>}
      {o.status !== "cancelled" && o.left_c === 0 && o.held_c === 0 && <span className="pill pill-ok">{t("Payée")}</span>}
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
const siteOf = (r: ListRow, t: T) =>
  r.kind === "web" ? [t("Site"), PAYMENT_LABEL[r.row.payment_method] ? t(PAYMENT_LABEL[r.row.payment_method]) : r.row.payment_method].filter(Boolean).join(" · ") : null;
const cityOf = (r: ListRow) => (r.kind === "web" && r.row.city ? r.row.city : null);

/** The rows. `client` false drops the client column and names, for a page that is already one client's. */
export async function OrderRows({ items, now, caption, client = true }: { items: ListRow[]; now: Date; caption: string; client?: boolean }) {
  const t = await adminT();
  return (
    <>
      <div className="dt-wrap">
        <table className="dt" data-orders-table>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col">{t("Commande")}</th>
              {client && <th scope="col">{t("Client")}</th>}
              <th scope="col">{t("État")}</th>
              <th scope="col" className="num">{t("Reste")}</th>
              <th scope="col">{t("Promise le")}</th>
              <th scope="col" className="num">{t("Âge")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((r) => {
              const phone = phoneOf(r);
              const due = dueOf(r);
              const reach = [phone && formatPhone(phone), cityOf(r)].filter(Boolean).join(" · ");
              return (
                <tr key={r.key} data-order-row={r.number} data-source={r.kind}>
                  <td className="ref">
                    <a className="dt-main" href={r.href}>{r.number}</a>
                    {r.kind === "web" && <span className="sub" data-site>{siteOf(r, t)}</span>}
                  </td>
                  {client && <td className="main-cell">{clientOf(r)}{reach && <span className="sub">{reach}</span>}</td>}
                  <td><span className="pills"><Pills r={r} t={t} /></span></td>
                  <td className="num">{left(r) ?? "—"}</td>
                  <td className="ref">{due ? formatDay(due) : "—"}</td>
                  <td className="num meta">{waited(r.created_at, now, t)}</td>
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
                  <strong>{client ? clientOf(r) : r.number}</strong>
                  <span className="age">{waited(r.created_at, now, t)}</span>
                </span>
                <span className="inbox-sub">
                  {client && <span>{r.number}</span>}
                  {r.kind === "web" && <span className="meta" data-site>{siteOf(r, t)}</span>}
                  <Pills r={r} t={t} />
                  {rest && <span className="meta">{t("Reste {amount}", { amount: rest })}</span>}
                  {due && <span className="meta">{t("Promise le {date}", { date: formatDay(due) })}</span>}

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
