"use client";

import Link from "next/link";
import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import { FirstRun, PageHeader, primaryLook, useNarrowList } from "@/components/admin/ui";
import { ListToolbar, ViewEmpty, ViewTable, type ViewField, type ViewNav, type ViewSortOption } from "@/components/admin/ui/views";
import type { ViewSection } from "@/components/admin/ui/views/ViewTable";
import { PAYMENT_LABEL } from "@/lib/admin/orders";
import { formatPhone } from "@/lib/admin/phone";
import { formatDay } from "@/lib/admin/time";
import { type ViewQuery, writeView } from "@/lib/admin/views/query";
import { formatMAD } from "@/lib/money";
import { type WebStatus, webStatusLabel } from "@/lib/orders/list";
import {
  ORDER_LABEL, ORDER_SOURCES, ORDER_STAGES, type OrderItem, type OrderSection, PAYS, PROMISED, ordersView,
} from "@/lib/orders/view";
import { ORDER_STATUS, type OrderStatus } from "@/lib/quotes/labels";
import type { SavedTab, TabCounts } from "@/lib/admin/views/tabs";
import { useOrderSelect } from "./OrdersBulk";

type Lang = "fr" | "en";

const T = {
  fr: {
    title: "Commandes",
    summary: (n: number, left: string, late: number) =>
      [n <= 1 ? `${n} commande` : `${n} commandes`, left && `${left} à encaisser`, late && (late === 1 ? "1 en retard" : `${late} en retard`)].filter(Boolean).join(" · "),
    search: "Nom, téléphone, ville, C-2026-… ou référence web",
    first: {
      title: "Pas encore de commande.",
      line: "Un devis accepté devient une commande, un achat sur le site aussi. Chacune se suit ici jusqu'à la livraison et au solde.",
      action: "Voir les devis",
    },
    empty: "Aucune commande ne correspond.",
    failed: "Une partie des commandes n'a pas pu être lue. Rechargez la page.",
    capped: "Les 1000 commandes les plus récentes de chaque origine sont prises en compte.",
    caption: "Commandes de l'atelier et du site",
    order: "Commande",
    client: "Client",
    state: "État",
    left: "Reste",
    due: "Promise le",
    created: "Passée le",
    toCollect: "à encaisser",
    onlyClient: "Ses commandes seulement",
    courier: "Chez le coursier",
    paid: "Payée",
    estimate: "Prix à confirmer",
    site: "Site",
    late: "En retard",
  },
  en: {
    title: "Orders",
    summary: (n: number, left: string, late: number) =>
      [n === 1 ? "1 order" : `${n} orders`, left && `${left} to collect`, late && `${late} late`].filter(Boolean).join(" · "),
    search: "Name, phone, city, C-2026-… or web reference",
    first: {
      title: "No orders yet.",
      line: "An accepted quote becomes an order, and so does a purchase on the site. Each one is followed here up to delivery and the balance.",
      action: "See the quotes",
    },
    empty: "No order matches.",
    failed: "Part of the orders could not be read. Reload the page.",
    capped: "The 1,000 newest orders of each source are counted.",
    caption: "Workshop and website orders",
    order: "Order",
    client: "Client",
    state: "Status",
    left: "Left",
    due: "Promised",
    created: "Placed",
    toCollect: "to collect",
    onlyClient: "Only their orders",
    courier: "With the courier",
    paid: "Paid",
    estimate: "Price to confirm",
    site: "Website",
    late: "Late",
  },
} as const;

/** order statuses in English; French reads the labels the rest of the admin uses */
const ATELIER_EN: Record<OrderStatus, string> = {
  confirmed: "Confirmed", in_production: "In production", ready: "Ready", out_for_delivery: "Out for delivery",
  delivered: "Delivered", done: "Done", on_hold: "On hold", cancelled: "Cancelled",
};
const WEB_EN: Record<WebStatus, string> = {
  new: "New", confirmed: "Confirmed", deposit_paid: "Deposit received", in_production: "In production",
  ready: "Ready", delivered: "Delivered", cancelled: "Cancelled",
};
const PAYMENT_EN: Record<string, string> = {
  cod: "Cash on delivery", card: "Card (CMI)", transfer: "Bank transfer", cashplus: "CashPlus", wafacash: "Wafacash", paypal: "PayPal", showroom: "At the showroom",
};

function tone(s: OrderStatus | WebStatus): BadgeVariant {
  if (s === "cancelled") return "error";
  if (s === "delivered" || s === "done" || s === "ready") return "success";
  if (s === "new" || s === "confirmed") return "warning";
  if (s === "on_hold") return "neutral";
  return "info";
}

export const ORDER_SORTS: Record<Lang, ViewSortOption[]> = {
  fr: [{ key: "created", label: "Date de commande" }, { key: "due", label: "Date promise" }, { key: "left", label: "Reste à encaisser" }],
  en: [{ key: "created", label: "Order date" }, { key: "due", label: "Promised date" }, { key: "left", label: "Left to collect" }],
};

/** the filter and group fields in the page's language; clients come from the rows and stay out of the menu */
export function orderFields(lang: Lang, clients: readonly { value: string; label: string }[]): ViewField[] {
  const L = ORDER_LABEL;
  return [
    { key: "stage", label: L.fields.stage[lang], options: ORDER_STAGES.map((v) => ({ value: v, label: L.stage[v][lang] })) },
    { key: "source", label: L.fields.source[lang], options: ORDER_SOURCES.map((v) => ({ value: v, label: L.source[v][lang] })) },
    { key: "pay", label: L.fields.pay[lang], options: PAYS.map((v) => ({ value: v, label: L.pay[v][lang] })) },
    { key: "promised", label: L.fields.promised[lang], options: PROMISED.map((v) => ({ value: v, label: L.promised[v][lang] })) },
    { key: "client", label: L.fields.client[lang], options: clients, menu: false },
  ];
}

const placed = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "fr" ? "fr-MA" : "en-GB", { day: "numeric", month: "short", timeZone: "Africa/Casablanca" }).format(new Date(iso));

export function OrdersView({
  query, counts, saved,
  items,
  sections,
  totals,
  clients,
  any,
  capped,
  failed,
  lang,
}: {
  query: ViewQuery;
  counts: TabCounts;
  saved: SavedTab[];
  items: OrderItem[];
  sections: OrderSection[];
  totals: { count: number; leftC: number; overdue: number };
  clients: { value: string; label: string }[];
  /** whether the atelier has any order at all, filters aside */
  any: boolean;
  capped: boolean;
  failed: boolean;
  lang: Lang;
}) {
  const t = T[lang];
  const nav: ViewNav = { spec: ordersView, query, path: "/admin/orders", page: "orders" };
  const fields = orderFields(lang, clients);
  const select = useOrderSelect() ?? undefined;
  const narrow = useNarrowList();

  const status = (i: OrderItem) => {
    const r = i.row;
    const label = r.kind === "atelier"
      ? (lang === "fr" ? ORDER_STATUS : ATELIER_EN)[r.row.status]
      : lang === "fr" ? webStatusLabel(r.row.status) : WEB_EN[r.row.status];
    const held = r.kind === "atelier" && r.row.held_c > 0;
    return (
      <span className="inline-flex flex-wrap gap-1">
        <Badge label={label} variant={tone(r.row.status)} />
        {r.kind === "web" && r.row.has_estimate && <Badge label={t.estimate} variant="purple" />}
        {held && <Badge label={t.courier} variant="yellow" />}
        {i.pay === "paid" && i.stage !== "delivered" && <Badge label={t.paid} variant="success" />}
      </span>
    );
  };
  /** "Site · À la livraison": where a web order came from and how it is paid (CON-82) */
  const via = (i: OrderItem) =>
    i.row.kind === "web"
      ? [t.site, (lang === "fr" ? PAYMENT_LABEL : PAYMENT_EN)[i.row.row.payment_method] ?? i.row.row.payment_method].filter(Boolean).join(" · ")
      : null;

  const title = (s: OrderSection) => {
    if (query.group === "client") {
      const only = writeView(ordersView, { ...query, f: { ...query.f, client: [s.key] }, group: null });
      return (
        <>
          <span>{s.label || "—"}</span>
          {!query.f.client && s.key !== "none" && (
            <Link
              href={`/admin/orders${only ? `?${only}` : ""}`}
              className="inline-flex min-h-11 items-center text-xs font-normal text-[var(--color-text-secondary)] underline-offset-2 hover:text-[var(--color-text-primary)] hover:underline md:min-h-0"
              data-only-client={s.key}
            >
              {t.onlyClient}
            </Link>
          )}
        </>
      );
    }
    const g = query.group as "stage" | "source" | "promised";
    return <span>{(ORDER_LABEL[g] as Record<string, Record<Lang, string>>)[s.key]?.[lang] ?? s.key}</span>;
  };
  const meta = (s: OrderSection) => [String(s.rows.length), s.leftC > 0 && `${formatMAD(s.leftC)} ${t.toCollect}`].filter(Boolean).join(" · ");
  const viewSections: ViewSection<OrderItem>[] | undefined =
    query.group ? sections.map((s) => ({ key: s.key, title: title(s), meta: meta(s), rows: s.rows })) : undefined;

  // nothing at all yet, filters aside: the page says what it is for instead of an empty table (CON-314)
  const fresh = !any && !failed;

  return (
    <div className="flex flex-col gap-4" data-orders>
      <PageHeader
        title={t.title}
        subtitle={<span data-orders-summary>{t.summary(totals.count, totals.leftC ? formatMAD(totals.leftC) : "", totals.overdue)}</span>}
        lang={lang}
      />
      {failed && (
        <p className="alert alert-bad" role="alert">
          {t.failed}
        </p>
      )}
      {fresh || <ListToolbar nav={nav} counts={counts} saved={saved} fields={fields} sorts={ORDER_SORTS[lang]} searchLabel={t.search} groupInList columns={[{ key: "client", label: t.client }, { key: "state", label: t.state }, { key: "left", label: t.left }, { key: "due", label: t.due }, { key: "created", label: t.created }]} lang={lang} />}
      {capped && <p className="text-sm text-[var(--color-text-secondary)]">{t.capped}</p>}

      {fresh ? (
        <FirstRun
          icon="package" help="devis-accepte" lang={lang} title={t.first.title} line={t.first.line}
          action={<Link className={primaryLook} href="/admin/quotes" data-first-action>{t.first.action}</Link>}
        />
      ) : items.length === 0 ? (
        <ViewEmpty nav={nav} title={t.empty} lang={lang} />
      ) : (
        <div data-orders-table>
          <ViewTable
            nav={nav}
            caption={t.caption}
            rows={items}
            sections={viewSections}
            rowKey={(i) => i.id}
            href={(i) => i.href}
            lang={lang}
            select={select}
            selectable={(i) => i.plannable}
            columns={[
              {
                key: "number",
                label: t.order,
                cell: (i) => (
                  <span data-order-number={i.number} data-source={i.source}>
                    <span className="whitespace-nowrap tabular-nums">{i.number}</span>
                    {via(i) && (
                      <span className="block text-xs font-normal text-[var(--color-text-secondary)]" data-site>
                        {via(i)}
                      </span>
                    )}
                    {/* on a phone the client column is hidden: say who under the number */}
                    <span className={`block text-xs font-normal text-[var(--color-text-secondary)] ${narrow ? "" : "md:hidden"}`}>{i.client}</span>
                  </span>
                ),
              },
              {
                key: "client",
                label: t.client,
                hideOnPhone: true,
                cell: (i) => (
                  <>
                    {i.client}
                    {(i.phone || i.city) && (
                      <span className="block text-xs whitespace-nowrap text-[var(--color-text-secondary)] tabular-nums">
                        {[i.phone && formatPhone(i.phone), i.city].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </>
                ),
              },
              { key: "state", label: t.state, cell: status },
              { key: "left", label: t.left, sort: "left", numeric: true, cell: (i) => <span className="whitespace-nowrap">{i.leftC ? formatMAD(i.leftC) : "—"}</span> },
              {
                key: "due",
                label: t.due,
                sort: "due",
                hideOnPhone: true,
                cell: (i) =>
                  i.due ? (
                    <span className={`whitespace-nowrap tabular-nums ${i.promised === "overdue" ? "font-medium text-[var(--color-text-error)]" : ""}`}>
                      {formatDay(i.due)}
                      {i.promised === "overdue" && <span className="sr-only">, {t.late}</span>}
                    </span>
                  ) : (
                    "—"
                  ),
              },
              { key: "created", label: t.created, sort: "created", numeric: true, hideOnPhone: true, cell: (i) => <span className="whitespace-nowrap">{placed(i.createdAt, lang)}</span> },
            ]}
          />
        </div>
      )}
    </div>
  );
}
