"use client";

import Link from "next/link";
import { useCallback, useMemo } from "react";
import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import { Info, Star } from "lucide-react";
import { PageHeader, useSelection } from "@/components/admin/ui";
import { ViewBar, ViewBoard, ViewCards, ViewEmpty, ViewTable, type ViewNav } from "@/components/admin/ui/views";
import { formatPhone } from "@/lib/admin/phone";
import type { ViewQuery } from "@/lib/admin/views/query";
import type { Channel } from "@/lib/clients/board";
import { STAGE_LABEL, type Stage } from "@/lib/clients/stage";
import { ClientsBulk } from "./ClientsBulk";
import { CLIENT_SORTS, clientFields, clientsView, type Lang } from "./spec";

/** one client as the page shows it: plain data, worked out on the server */
export type ClientItem = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  cityKey: string;
  kind: "private" | "pro";
  blocked: boolean;
  stage: Stage;
  lastAt: string;
  spent: number;
  channels: Channel[];
  piece: string | null;
  /** a signed workshop photo or a catalogue picture of the last piece */
  photo: string | null;
};

const STAGE_TONE: Record<Stage, BadgeVariant> = {
  new: "info",
  quoted: "purple",
  ordered: "blue",
  delivered: "success",
  "follow-up": "warning",
  inactive: "neutral",
};

const T = {
  fr: {
    subtitle: "Une fiche par numéro de téléphone. L'étape suit les demandes, devis et commandes.",
    reviews: "Avis",
    search: "Nom, téléphone, e-mail ou ville",
    empty: "Aucun client ne correspond.",
    none: "Aucun client pour l'instant. Chaque demande du site crée ou complète une fiche.",
    failed: "Une partie des données n'a pas pu être lue. Rechargez la page.",
    capped: (n: number) => `Les ${n} fiches les plus récentes sont affichées.`,
    boardNote: "L'étape se calcule à partir des demandes, devis et commandes : elle ne se déplace pas à la main.",
    client: "Client",
    phone: "Téléphone",
    piece: "Dernière pièce",
    spent: "Total dépensé",
    last: "Dernier contact",
    pro: "Pro",
    blocked: "Bloqué",
  },
  en: {
    subtitle: "One file per phone number. The stage follows requests, quotes and orders.",
    reviews: "Reviews",
    search: "Name, phone, e-mail or city",
    empty: "No client matches.",
    none: "No clients yet. Every request from the site creates or completes a file.",
    failed: "Part of the data could not be read. Reload the page.",
    capped: (n: number) => `The ${n} newest files are shown.`,
    boardNote: "The stage is worked out from requests, quotes and orders, so it cannot be moved by hand.",
    client: "Client",
    phone: "Phone",
    piece: "Last piece",
    spent: "Total spent",
    last: "Last contact",
    pro: "Pro",
    blocked: "Blocked",
  },
} as const;

const mad = (n: number, lang: Lang) => (n ? `${new Intl.NumberFormat(lang === "fr" ? "fr-MA" : "en-GB").format(n)} MAD` : "—");

/** "il y a 12 jours", "3 months ago": how long since the last contact, measured from the server's now */
function since(iso: string, now: string, lang: Lang): string {
  const days = Math.max(0, Math.floor((Date.parse(now) - Date.parse(iso)) / 86_400_000));
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  if (days < 30) return rtf.format(-days, "day");
  if (days < 365) return rtf.format(-Math.floor(days / 30), "month");
  return rtf.format(-Math.floor(days / 365), "year");
}

export function ClientsView({
  query,
  items,
  total,
  capped,
  failed,
  cities,
  now,
  lang,
}: {
  query: ViewQuery;
  items: ClientItem[];
  total: number;
  capped: boolean;
  failed: boolean;
  cities: { value: string; label: string }[];
  now: string;
  lang: Lang;
}) {
  const t = T[lang];
  const nav: ViewNav = { spec: clientsView, query, path: "/admin/clients", page: "clients" };
  const fields = clientFields(lang, cities);
  const group = fields.find((f) => f.key === (query.group ?? "stage"))!;
  const href = (c: ClientItem) => `/admin/clients/${c.id}`;
  const stage = (c: ClientItem) => <Badge label={STAGE_LABEL[c.stage][lang]} variant={STAGE_TONE[c.stage]} />;
  const tags = (c: ClientItem) =>
    (c.kind === "pro" || c.blocked) && (
      <span className="ml-2 inline-flex gap-1 align-middle">
        {c.kind === "pro" && <Badge label={t.pro} variant="yellow" />}
        {c.blocked && <Badge label={t.blocked} variant="error" />}
      </span>
    );

  // the board is read-only and has no boxes; the list and the cards share one selection
  const order = useMemo(() => (query.view === "board" ? [] : items.map((c) => c.id)), [items, query.view]);
  const byId = useMemo(() => new Map(items.map((c) => [c.id, c])), [items]);
  const name = useCallback((id: string) => byId.get(id)?.name ?? "", [byId]);
  const { select, ids, clear } = useSelection(order, name, lang);
  const chosen = ids.map((id) => byId.get(id)!).filter(Boolean);

  return (
    // the board needs the room: six stage columns do not fit the 880 px reading width (admin.css .page > *)
    <div className={`flex flex-col gap-4 ${query.view === "board" && items.length ? "!max-w-none" : ""}`} data-clients>
      <PageHeader
        title="Clients"
        subtitle={t.subtitle}
        lang={lang}
        primary={
          <Link className="btn btn-quiet btn-small" href="/admin/reviews" data-reviews-link>
            <Star aria-hidden="true" strokeWidth={1.75} />
            {t.reviews}
          </Link>
        }
      />
      {failed && (
        <p className="alert alert-bad" role="alert">
          {t.failed}
        </p>
      )}
      <ViewBar nav={nav} fields={fields} sorts={CLIENT_SORTS[lang]} searchLabel={t.search} lang={lang} />
      {capped && <p className="text-sm text-[var(--color-text-secondary)]">{t.capped(total)}</p>}

      {items.length === 0 ? (
        <ViewEmpty nav={nav} title={total === 0 ? t.none : t.empty} lang={lang} />
      ) : query.view === "board" ? (
        <>
          <p className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)]" data-board-note>
            <Info aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
            {t.boardNote}
          </p>
          {/* read-only: no onMove, the stage follows what happened */}
          <ViewBoard
            key={query.group}
            field={group}
            items={items.map((c) => ({ id: c.id, title: c.name, href: href(c), column: group.key === "city" ? c.cityKey : c.stage, row: c }))}
            render={({ row: c }) => (
              <span className="flex flex-col gap-0.5">
                {c.piece && <span className="truncate">{c.piece}</span>}
                <span className="flex items-center justify-between gap-2 text-xs">
                  <span className="tabular-nums">{c.spent ? mad(c.spent, lang) : ""}</span>
                  <span>{since(c.lastAt, now, lang)}</span>
                </span>
              </span>
            )}
            lang={lang}
          />
        </>
      ) : query.view === "cards" ? (
        <ViewCards
          label="Clients"
          select={select}
          items={items.map((c) => ({
            id: c.id,
            href: href(c),
            title: c.name,
            image: c.photo ? { src: c.photo, alt: c.piece ?? c.name } : undefined,
            meta: [c.piece, c.city].filter(Boolean).join(" · ") || undefined,
            footer: (
              <span className="flex items-center justify-between gap-2">
                {stage(c)}
                <span className="text-sm tabular-nums">{mad(c.spent, lang)}</span>
              </span>
            ),
          }))}
        />
      ) : (
        <div data-clients-table>
          <ViewTable
            nav={nav}
            caption="Clients"
            rows={items}
            rowKey={(c) => c.id}
            href={href}
            lang={lang}
            select={select}
            columns={[
              {
                key: "name",
                label: t.client,
                sort: "name",
                cell: (c) => (
                  <>
                    {c.name}
                    {tags(c)}
                    {/* on a phone the last-contact column is hidden: say it under the name */}
                    <span className="block text-xs text-[var(--color-text-secondary)] md:hidden">{since(c.lastAt, now, lang)}</span>
                  </>
                ),
              },
              { key: "phone", label: t.phone, hideOnPhone: true, cell: (c) => <span className="tabular-nums whitespace-nowrap">{c.phone ? formatPhone(c.phone) : "—"}</span> },
              { key: "city", label: fields[1].label, hideOnPhone: true, cell: (c) => c.city ?? "—" },
              { key: "stage", label: fields[0].label, cell: stage },
              { key: "piece", label: t.piece, hideOnPhone: true, cell: (c) => <span className="line-clamp-1">{c.piece ?? "—"}</span> },
              { key: "spent", label: t.spent, sort: "spent", numeric: true, hideOnPhone: true, cell: (c) => mad(c.spent, lang) },
              { key: "last", label: t.last, sort: "last", numeric: true, hideOnPhone: true, cell: (c) => <span className="whitespace-nowrap">{since(c.lastAt, now, lang)}</span> },
            ]}
          />
        </div>
      )}
      <ClientsBulk chosen={chosen} onClear={clear} lang={lang} />
    </div>
  );
}
