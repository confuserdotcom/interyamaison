"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import { FirstRun, PageHeader, primaryLook, quietLook } from "@/components/admin/ui";
import { ListToolbar, ViewEmpty, ViewTable, type ViewField, type ViewNav, type ViewOption, type ViewSortOption } from "@/components/admin/ui/views";
import type { ViewSection } from "@/components/admin/ui/views/ViewTable";
import { formatDay } from "@/lib/admin/time";
import { type ViewQuery, writeView } from "@/lib/admin/views/query";
import { INVOICE_STATES, type InvoiceItem, type InvoiceNote, type InvoiceSection, type InvoiceState, invoicesView } from "@/lib/invoices/view";
import type { SavedTab, TabCounts } from "@/lib/admin/views/tabs";
import { formatMAD } from "@/lib/money";

type Lang = "fr" | "en";

const T = {
  fr: {
    title: "Factures",
    summary: (n: number, credits: number, due: string) =>
      [n <= 1 ? `${n} facture` : `${n} factures`, credits && (credits === 1 ? "1 avoir" : `${credits} avoirs`), due && `${due} à encaisser`].filter(Boolean).join(" · "),
    search: "Nom, ICE, F-2026-… ou C-2026-…",
    first: {
      title: "Pas encore de facture.",
      line: "Une facture se fait depuis la fiche d'une commande, onglet Documents. Toutes arrivent ici, mois par mois, avec ce que chacune doit encore.",
      action: "Voir les commandes",
    },
    empty: "Aucune facture ne correspond.",
    emptyMonth: (m: string) => `Aucune facture en ${m}.`,
    failed: "Une partie des factures n'a pas pu être lue : les totaux sont incomplets. Rechargez la page.",
    capped: (n: number) => `Seules les ${n} factures les plus récentes sont comptées, dans la liste et dans les totaux à encaisser.`,
    unknown: (n: number) =>
      n === 1
        ? "Votre accès ne montre pas la commande d'une facture : son paiement n'est pas connu ici, et les totaux à encaisser ne la comptent pas."
        : `Votre accès ne montre pas la commande de ${n} factures : leur paiement n'est pas connu ici, et les totaux à encaisser ne les comptent pas.`,
    caption: "Factures et avoirs",
    fields: { state: "État", month: "Mois", client: "Client" },
    states: { unpaid: "Impayées", partial: "Payées en partie", unknown: "Paiement non connu", paid: "Payées", cancelled: "Annulées", credit: "Avoirs" } satisfies Record<InvoiceState, string>,
    state: { unpaid: "Impayée", partial: "Payée en partie", unknown: "Non connu", paid: "Payée", cancelled: "Annulée", credit: "Avoir" } satisfies Record<InvoiceState, string>,
    note: { courier: "Chez le coursier", "order-cancelled": "Commande annulée", "price-changed": "Prix changé", "payment-voided": "Paiement annulé" } satisfies Record<InvoiceNote, string>,
    cancelledBy: (n: string) => `par ${n}`,
    cancels: (n: string) => `annule ${n}`,
    number: "Facture",
    client: "Client",
    total: "Total TTC",
    due: "Reste dû",
    issued: "Émise le",
    toCollect: "à encaisser",
    onlyClient: "Ses factures seulement",
  },
  en: {
    title: "Invoices",
    summary: (n: number, credits: number, due: string) =>
      [n === 1 ? "1 invoice" : `${n} invoices`, credits && (credits === 1 ? "1 credit note" : `${credits} credit notes`), due && `${due} to collect`].filter(Boolean).join(" · "),
    search: "Name, ICE, F-2026-… or C-2026-…",
    first: {
      title: "No invoices yet.",
      line: "An invoice is made from an order's page, Documents tab. They all land here, month by month, with what each one still owes.",
      action: "See the orders",
    },
    empty: "No invoice matches.",
    emptyMonth: (m: string) => `No invoices in ${m}.`,
    failed: "Part of the invoices could not be read: the totals are incomplete. Reload the page.",
    capped: (n: number) => `Only the ${n} newest invoices are counted, in the list and in the totals to collect.`,
    unknown: (n: number) =>
      n === 1
        ? "Your access does not show the order of one invoice: its payment is not known here, and the totals to collect leave it out."
        : `Your access does not show the orders of ${n} invoices: their payment is not known here, and the totals to collect leave them out.`,
    caption: "Invoices and credit notes",
    fields: { state: "Status", month: "Month", client: "Client" },
    states: { unpaid: "Unpaid", partial: "Partly paid", unknown: "Payment not known", paid: "Paid", cancelled: "Cancelled", credit: "Credit notes" } satisfies Record<InvoiceState, string>,
    state: { unpaid: "Unpaid", partial: "Partly paid", unknown: "Not known", paid: "Paid", cancelled: "Cancelled", credit: "Credit note" } satisfies Record<InvoiceState, string>,
    note: { courier: "With the courier", "order-cancelled": "Order cancelled", "price-changed": "Price changed", "payment-voided": "Payment voided" } satisfies Record<InvoiceNote, string>,
    cancelledBy: (n: string) => `by ${n}`,
    cancels: (n: string) => `cancels ${n}`,
    number: "Invoice",
    client: "Client",
    total: "Total incl. VAT",
    due: "Due",
    issued: "Issued",
    toCollect: "to collect",
    onlyClient: "Only their invoices",
  },
} as const;

const TONE: Record<InvoiceState, BadgeVariant> = { unpaid: "warning", partial: "info", unknown: "neutral", paid: "success", cancelled: "error", credit: "purple" };

const SORTS: Record<Lang, ViewSortOption[]> = {
  fr: [{ key: "issued", label: "Date d'émission" }, { key: "due", label: "Reste dû" }],
  en: [{ key: "issued", label: "Issue date" }, { key: "due", label: "Amount due" }],
};

export function InvoicesView({ query, counts, saved, items, sections, totals, clients, months, any, orders, capped, failed, lang, children }: {
  query: ViewQuery;
  counts: TabCounts;
  saved: SavedTab[];
  items: InvoiceItem[];
  sections: InvoiceSection[];
  totals: { invoices: number; credits: number; unknown: number; dueC: number };
  clients: ViewOption[];
  /** newest first, named in the page's language */
  months: ViewOption[];
  /** whether there is any invoice at all, filters aside */
  any: boolean;
  /** may open the orders (sales.read), where an invoice is made */
  orders: boolean;
  /** how many rows were read when there were more; 0 when all were */
  capped: number;
  failed: boolean;
  lang: Lang;
  /** the accountant's month, between the title and the list */
  children: ReactNode;
}) {
  const t = T[lang];
  const nav: ViewNav = { spec: invoicesView, query, path: "/admin/invoices", page: "invoices" };
  const monthName = (m: string) => months.find((x) => x.value === m)?.label ?? m;
  const fields: ViewField[] = [
    // "not known" is offered only to someone it happens to
    { key: "state", label: t.fields.state, options: INVOICE_STATES.filter((s) => s !== "unknown" || totals.unknown > 0 || query.f.state?.includes(s)).map((v) => ({ value: v, label: t.states[v] })) },
    { key: "month", label: t.fields.month, options: months },
    { key: "client", label: t.fields.client, options: clients, menu: false },
  ];

  const title = (s: InvoiceSection) => {
    if (query.group === "month") return <span className="capitalize">{monthName(s.key)}</span>;
    if (query.group === "state") return <span>{t.states[s.key as InvoiceState]}</span>;
    const only = writeView(invoicesView, { ...query, f: { ...query.f, client: [s.key] }, group: null });
    return (
      <>
        <span>{s.label ?? "—"}</span>
        {!query.f.client && s.key !== "none" && (
          <Link
            href={`/admin/invoices?${only}`}
            className="inline-flex min-h-11 items-center text-xs font-normal text-[var(--color-text-secondary)] underline-offset-2 hover:text-[var(--color-text-primary)] hover:underline md:min-h-0"
            data-only-client={s.key}
          >
            {t.onlyClient}
          </Link>
        )}
      </>
    );
  };
  const meta = (s: InvoiceSection) => (s.key === "unknown" ? String(s.rows.length) : `${s.rows.length} · ${formatMAD(s.dueC)} ${t.toCollect}`);
  const viewSections: ViewSection<InvoiceItem>[] | undefined = query.group ? sections.map((s) => ({ key: s.key, title: title(s), meta: meta(s), rows: s.rows })) : undefined;

  const asked = query.f.month;
  const onlyMonth = asked?.length === 1 && Object.keys(query.f).length === 1 && !query.q;

  // nothing at all yet, filters aside: the page says what it is for instead of an empty table (CON-314)
  const fresh = !any && !failed;

  return (
    <div className="flex flex-col gap-4" data-invoices-page>
      <PageHeader
        title={t.title}
        subtitle={<span data-invoices-summary>{t.summary(totals.invoices, totals.credits, totals.dueC ? formatMAD(totals.dueC) : "")}</span>}
        lang={lang}
      />
      {children}
      {failed && <p className="alert alert-bad" role="alert">{t.failed}</p>}
      {fresh || <ListToolbar nav={nav} counts={counts} saved={saved} fields={fields} sorts={SORTS[lang]} searchLabel={t.search} groupInList lang={lang} />}
      {capped > 0 && <p className="text-sm text-[var(--color-text-secondary)]" role="status">{t.capped(capped)}</p>}
      {totals.unknown > 0 && <p className="text-sm text-[var(--color-text-secondary)]" role="status" data-invoices-unknown>{t.unknown(totals.unknown)}</p>}

      {fresh ? (
        <FirstRun
          icon="receipt" help="facturer" lang={lang} title={t.first.title} line={t.first.line}
          action={orders ? <Link className={primaryLook} href="/admin/orders" data-first-action>{t.first.action}</Link> : undefined}
        />
      ) : items.length === 0 ? (
        <div data-invoices-empty>
          <ViewEmpty nav={nav} title={onlyMonth ? t.emptyMonth(monthName(asked[0])) : t.empty} lang={lang} />
        </div>
      ) : (
        <div data-invoices-table>
          <ViewTable
            nav={nav}
            caption={t.caption}
            rows={items}
            sections={viewSections}
            rowKey={(i) => i.id}
            // an invoice has no page of its own: its order holds the PDF, the e-mail and the credit note
            href={(i) => (i.order ? `/admin/orders/${i.order}?tab=documents` : `/admin/invoices?${new URLSearchParams({ q: i.number })}`)}
            lang={lang}
            columns={[
              {
                key: "number",
                label: t.number,
                cell: (i) => (
                  <span data-invoice-row={i.number}>
                    <span className="whitespace-nowrap tabular-nums">{i.number}</span>
                    {i.order && <span className="block text-xs font-normal whitespace-nowrap text-[var(--color-text-secondary)] tabular-nums">{i.order}</span>}
                    {/* on a phone the client and date columns are hidden: say them here */}
                    <span className="block text-xs font-normal text-[var(--color-text-secondary)] md:hidden">
                      {i.buyer}, <span className="whitespace-nowrap tabular-nums">{formatDay(i.issuedOn)}</span>
                    </span>
                  </span>
                ),
              },
              {
                key: "client",
                label: t.client,
                hideOnPhone: true,
                cell: (i) => (
                  <>
                    {i.buyer}
                    {/* billed to another name than the client's, a company for example */}
                    {i.client && i.client !== i.buyer && <span className="block text-xs text-[var(--color-text-secondary)]">{i.client}</span>}
                  </>
                ),
              },
              {
                key: "state",
                label: t.fields.state,
                cell: (i) => (
                  <span className="inline-flex flex-wrap items-center gap-1" data-state={i.state}>
                    <Badge label={t.state[i.state]} variant={TONE[i.state]} />
                    {i.note && <Badge label={t.note[i.note]} variant="yellow" />}
                    {i.link && (
                      <span className="text-xs text-[var(--color-text-secondary)] tabular-nums">{i.state === "credit" ? t.cancels(i.link) : t.cancelledBy(i.link)}</span>
                    )}
                  </span>
                ),
              },
              {
                key: "total",
                label: t.total,
                numeric: true,
                hideOnPhone: true,
                cell: (i) => <span className="whitespace-nowrap">{formatMAD(i.state === "credit" ? -i.ttcC : i.ttcC)}</span>,
              },
              {
                key: "due",
                label: t.due,
                sort: "due",
                numeric: true,
                cell: (i) => <span className="whitespace-nowrap" data-due={i.state === "unknown" ? "" : i.dueC}>{i.state === "unknown" ? "?" : i.dueC ? formatMAD(i.dueC) : "—"}</span>,
              },
              { key: "issued", label: t.issued, sort: "issued", numeric: true, hideOnPhone: true, cell: (i) => <span className="whitespace-nowrap">{formatDay(i.issuedOn)}</span> },
              {
                key: "pdf",
                label: "PDF",
                // on a phone the row opens the order's documents, where the PDF is: no room for a column
                hideOnPhone: true,
                // above the row's own link, so it keeps its click
                cell: (i) => (
                  <a className={`${quietLook} relative z-1`} href={`/admin/invoices/${i.number}/pdf`} target="_blank" rel="noopener" aria-label={`PDF ${i.number}`}>
                    PDF
                  </a>
                ),
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}
