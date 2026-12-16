"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { PageHeader } from "@/components/admin/ui";
import { ListToolbar, ViewBoard, ViewCards, ViewEmpty, ViewTable, type ViewNav } from "@/components/admin/ui/views";
import type { ViewQuery } from "@/lib/admin/views/query";
import type { DemoClient } from "./data";
import { FIELDS, SORTS, demoView } from "./spec";

const mad = (n: number, lang: "fr" | "en") => (n ? `${new Intl.NumberFormat(lang === "fr" ? "fr-MA" : "en-GB").format(n)} MAD` : "—");
const date = (d: string, lang: "fr" | "en") => new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short" }).format(new Date(d));
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function Demo({ query, rows, lang }: { query: ViewQuery; rows: DemoClient[]; lang: "fr" | "en" }) {
  const nav: ViewNav = { spec: demoView, query, path: "/admin/preview/views", page: "preview-views" };
  const fields = FIELDS[lang];
  const label = (key: string, v: string) => fields.find((f) => f.key === key)?.options.find((o) => o.value === v)?.label ?? v;
  const group = fields.find((f) => f.key === (query.group ?? "stage"))!;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={lang === "fr" ? "Aperçu des vues" : "Views preview"} subtitle={lang === "fr" ? "Données inventées. Liste, tableau et cartes sur les mêmes clients." : "Made-up data. List, board and cards over the same clients."} lang={lang} />
      <ListToolbar nav={nav} fields={fields} sorts={SORTS[lang]} searchLabel={lang === "fr" ? "Nom, pièce ou ville" : "Name, piece or city"} lang={lang} />
      {rows.length === 0 ? (
        <ViewEmpty nav={nav} title={lang === "fr" ? "Aucun client ne correspond." : "No client matches."} lang={lang} />
      ) : query.view === "board" ? (
        <ViewBoard
          key={query.group}
          field={group}
          items={rows.map((r) => ({ id: r.id, title: r.name, href: `/admin/preview/views#${r.id}`, column: group.key === "city" ? r.city : r.stage, row: r }))}
          render={(it) => (
            <span className="flex items-center justify-between gap-2">
              <span className="truncate">{it.row.piece}</span>
              <span className="tabular-nums">{mad(it.row.spent, lang)}</span>
            </span>
          )}
          // the preview pretends to save; a real page calls its server action here
          onMove={() => wait(300)}
          lang={lang}
        />
      ) : query.view === "cards" ? (
        <ViewCards
          label={lang === "fr" ? "Clients" : "Clients"}
          items={rows.map((r) => ({
            id: r.id,
            href: `/admin/preview/views#${r.id}`,
            title: r.name,
            image: { src: r.photo, alt: r.piece },
            meta: `${r.piece} · ${label("city", r.city)}`,
            footer: (
              <span className="flex items-center justify-between">
                <Badge label={label("stage", r.stage)} />
                <span className="text-sm tabular-nums">{mad(r.spent, lang)}</span>
              </span>
            ),
          }))}
        />
      ) : (
        <ViewTable
          nav={nav}
          caption="Clients"
          rows={rows}
          rowKey={(r) => r.id}
          href={(r) => `/admin/preview/views#${r.id}`}
          lang={lang}
          columns={[
            { key: "name", label: lang === "fr" ? "Client" : "Client", sort: "name", cell: (r) => r.name },
            { key: "stage", label: fields[0].label, cell: (r) => <Badge label={label("stage", r.stage)} /> },
            { key: "piece", label: lang === "fr" ? "Pièce" : "Piece", hideOnPhone: true, cell: (r) => r.piece },
            { key: "city", label: fields[1].label, hideOnPhone: true, cell: (r) => label("city", r.city) },
            { key: "spent", label: lang === "fr" ? "Montant" : "Amount", sort: "spent", numeric: true, hideOnPhone: true, cell: (r) => mad(r.spent, lang) },
            { key: "last", label: lang === "fr" ? "Activité" : "Activity", sort: "last", numeric: true, cell: (r) => date(r.last, lang) },
          ]}
        />
      )}
    </div>
  );
}
