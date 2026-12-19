"use client";

import Link from "next/link";
import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import { FirstRun, PageHeader, primaryLook } from "@/components/admin/ui";
import { ListToolbar, ViewEmpty, ViewTable, type ViewField, type ViewNav, type ViewOption, type ViewSortOption } from "@/components/admin/ui/views";
import type { ViewSection } from "@/components/admin/ui/views/ViewTable";
import { formatPhone } from "@/lib/admin/phone";
import { formatDay } from "@/lib/admin/time";
import { type ViewQuery, writeView } from "@/lib/admin/views/query";
import { formatMAD } from "@/lib/money";
import type { SavedTab, TabCounts } from "@/lib/admin/views/tabs";
import { QUOTE_STATES, type QuoteItem, type QuoteSection, type QuoteState, quotesView } from "@/lib/quotes/view";

type Lang = "fr" | "en";

const T = {
  fr: {
    title: "Devis",
    summary: (n: number, open: number) => `${n} devis · ${open} en cours`,
    search: "Nom, téléphone, e-mail ou DV-2026-…",
    first: {
      title: "Pas encore de devis.",
      line: "Un devis se fait depuis une demande de la boîte ou depuis la fiche d'un client. Il arrive ici, avec ce qu'il attend : envoi, réponse, relance.",
      action: "Ouvrir la boîte",
    },
    empty: "Aucun devis ne correspond.",
    failed: "Une partie des devis n'a pas pu être lue : les totaux sont incomplets. Rechargez la page.",
    capped: (n: number) => `Seuls les ${n} devis les plus récents sont comptés, dans la liste et dans les totaux.`,
    caption: "Devis",
    fields: { state: "État", client: "Client" },
    states: { draft: "Brouillons", sent: "Envoyés", expired: "Expirés", accepted: "Acceptés", refused: "Refusés", replaced: "Remplacés" } satisfies Record<QuoteState, string>,
    state: { draft: "Brouillon", sent: "Envoyé", expired: "Expiré", accepted: "Accepté", refused: "Refusé", replaced: "Remplacé" } satisfies Record<QuoteState, string>,
    number: "Devis",
    client: "Client",
    total: "Montant",
    valid: "Valable jusqu'au",
    age: "Âge",
    onlyClient: "Ses devis seulement",
  },
  en: {
    title: "Quotes",
    summary: (n: number, open: number) => `${n === 1 ? "1 quote" : `${n} quotes`} · ${open} open`,
    search: "Name, phone, e-mail or DV-2026-…",
    first: {
      title: "No quotes yet.",
      line: "A quote is made from a request in the inbox or from a client's page. It lands here, with what it is waiting for: sending, an answer, a reminder.",
      action: "Open the inbox",
    },
    empty: "No quote matches.",
    failed: "Part of the quotes could not be read: the totals are incomplete. Reload the page.",
    capped: (n: number) => `Only the ${n} newest quotes are counted, in the list and in the totals.`,
    caption: "Quotes",
    fields: { state: "Status", client: "Client" },
    states: { draft: "Drafts", sent: "Sent", expired: "Expired", accepted: "Accepted", refused: "Declined", replaced: "Replaced" } satisfies Record<QuoteState, string>,
    state: { draft: "Draft", sent: "Sent", expired: "Expired", accepted: "Accepted", refused: "Declined", replaced: "Replaced" } satisfies Record<QuoteState, string>,
    number: "Quote",
    client: "Client",
    total: "Amount",
    valid: "Valid until",
    age: "Age",
    onlyClient: "Only their quotes",
  },
} as const;

const TONE: Record<QuoteState, BadgeVariant> = { draft: "warning", sent: "info", expired: "error", accepted: "success", refused: "error", replaced: "neutral" };

const SORTS: Record<Lang, ViewSortOption[]> = {
  fr: [{ key: "created", label: "Date du devis" }, { key: "total", label: "Montant" }],
  en: [{ key: "created", label: "Quote date" }, { key: "total", label: "Amount" }],
};

export function QuotesView({ query, counts, saved, items, sections, totals, ages, clients, any, capped, failed, lang }: {
  query: ViewQuery;
  counts: TabCounts;
  saved: SavedTab[];
  items: QuoteItem[];
  sections: QuoteSection[];
  totals: { count: number; open: number };
  /** "3 j" by quote id, since it was sent (or made, for a draft) */
  ages: Record<string, string>;
  clients: ViewOption[];
  /** whether there is any quote at all, filters aside */
  any: boolean;
  /** how many rows were read when there were more; 0 when all were */
  capped: number;
  failed: boolean;
  lang: Lang;
}) {
  const t = T[lang];
  const nav: ViewNav = { spec: quotesView, query, path: "/admin/quotes", page: "quotes" };
  const fields: ViewField[] = [
    { key: "state", label: t.fields.state, options: QUOTE_STATES.map((v) => ({ value: v, label: t.states[v] })) },
    { key: "client", label: t.fields.client, options: clients, menu: false },
  ];

  const title = (s: QuoteSection) => {
    if (query.group === "state") return <span>{t.states[s.key as QuoteState]}</span>;
    const only = writeView(quotesView, { ...query, f: { ...query.f, client: [s.key] }, group: null });
    return (
      <>
        <span>{s.label}</span>
        {!query.f.client && (
          <Link
            href={`/admin/quotes?${only}`}
            className="inline-flex min-h-11 items-center text-xs font-normal text-[var(--color-text-secondary)] underline-offset-2 hover:text-[var(--color-text-primary)] hover:underline md:min-h-0"
            data-only-client={s.key}
          >
            {t.onlyClient}
          </Link>
        )}
      </>
    );
  };
  const viewSections: ViewSection<QuoteItem>[] | undefined = query.group
    ? sections.map((s) => ({ key: s.key, title: title(s), meta: `${s.rows.length} · ${formatMAD(s.totalC)}`, rows: s.rows }))
    : undefined;

  // nothing at all yet, filters aside: the page says what it is for instead of an empty table (CON-314)
  const fresh = !any && !failed;

  return (
    <div className="flex flex-col gap-4" data-quotes>
      <PageHeader title={t.title} subtitle={<span data-quotes-summary>{t.summary(totals.count, totals.open)}</span>} lang={lang} />
      {failed && <p className="alert alert-bad" role="alert">{t.failed}</p>}
      {fresh || <ListToolbar nav={nav} counts={counts} saved={saved} fields={fields} sorts={SORTS[lang]} searchLabel={t.search} groupInList lang={lang} />}
      {capped > 0 && <p className="text-sm text-[var(--color-text-secondary)]" role="status">{t.capped(capped)}</p>}

      {fresh ? (
        <FirstRun
          icon="file-text" help="demande-du-site" lang={lang} title={t.first.title} line={t.first.line}
          action={<Link className={primaryLook} href="/admin/requests" data-first-action>{t.first.action}</Link>}
        />
      ) : items.length === 0 ? (
        <ViewEmpty nav={nav} title={t.empty} lang={lang} />
      ) : (
        <div data-quotes-table>
          <ViewTable
            nav={nav}
            caption={t.caption}
            rows={items}
            sections={viewSections}
            rowKey={(i) => i.id}
            href={(i) => `/admin/quotes/${i.number}`}
            lang={lang}
            columns={[
              {
                key: "number",
                label: t.number,
                cell: (i) => (
                  <span data-quote={i.number}>
                    <span className="whitespace-nowrap tabular-nums">{i.number}</span>
                    {/* on a phone the client column is hidden: say who under the number */}
                    <span className="block text-xs font-normal text-[var(--color-text-secondary)] md:hidden">{i.client}</span>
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
                    {i.phone && <span className="block text-xs whitespace-nowrap text-[var(--color-text-secondary)] tabular-nums">{formatPhone(i.phone)}</span>}
                  </>
                ),
              },
              {
                key: "state",
                label: t.fields.state,
                cell: (i) => (
                  <span data-state={i.state}>
                    <Badge label={t.state[i.state]} variant={TONE[i.state]} />
                    {/* the date column is hidden on a phone: a quote still waiting says until when */}
                    {i.validUntil && (i.state === "sent" || i.state === "expired") && (
                      <span className="block pt-0.5 text-xs whitespace-nowrap text-[var(--color-text-secondary)] tabular-nums md:hidden">
                        <span className="sr-only">{t.valid} </span>
                        {formatDay(i.validUntil)}
                      </span>
                    )}
                  </span>
                ),
              },
              { key: "total", label: t.total, sort: "total", numeric: true, cell: (i) => <span className="whitespace-nowrap">{formatMAD(i.totalC)}</span> },
              { key: "valid", label: t.valid, hideOnPhone: true, cell: (i) => <span className="whitespace-nowrap tabular-nums">{i.validUntil ? formatDay(i.validUntil) : "—"}</span> },
              { key: "age", label: t.age, sort: "created", numeric: true, hideOnPhone: true, cell: (i) => <span className="whitespace-nowrap text-[var(--color-text-secondary)]">{ages[i.id]}</span> },
            ]}
          />
        </div>
      )}
    </div>
  );
}
