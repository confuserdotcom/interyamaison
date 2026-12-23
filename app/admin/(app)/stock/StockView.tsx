"use client";

import { ShoppingCart } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { FirstRun, linkLook, PageHeader } from "@/components/admin/ui";
import { ListToolbar, ViewEmpty, ViewTable, type ViewColumn, type ViewField, type ViewNav } from "@/components/admin/ui/views";
import { type T, translator } from "@/lib/admin/i18n";
import type { AdminLang } from "@/lib/admin/lang";
import { type ViewQuery, writeView } from "@/lib/admin/views/query";
import { KIND_LABEL, MATERIAL_KINDS, type MaterialKind, qtyLabel } from "@/lib/stock/bom";
import { variantLabel } from "@/lib/stock/form";
import { LEVELS, type Level, type MaterialItem, type MaterialSection, STOCK_LABEL, stockView } from "@/lib/stock/view";
import type { Role } from "@/lib/admin/permissions/matrix";
import { movesFor } from "@/lib/stock/moves";
import { MoveForm } from "./MoveForm";
import type { SavedTab, TabCounts } from "@/lib/admin/views/tabs";
import { primary } from "./ui";

/** more suppliers than this and the Filter menu would be a list of names: their sections lead to them instead */
const SUPPLIERS_IN_MENU = 12;

function stockFields(t: T, suppliers: readonly { value: string; label: string }[]): ViewField[] {
  const L = STOCK_LABEL;
  return [
    { key: "level", label: t(L.fields.level), options: LEVELS.map((v) => ({ value: v, label: t(L.level[v]) })) },
    { key: "kind", label: t(L.fields.kind), options: MATERIAL_KINDS.map((v) => ({ value: v, label: t(KIND_LABEL[v]) })) },
    {
      key: "supplier", label: t(L.fields.supplier), options: [...suppliers, { value: "none", label: t(L.noSupplier) }],
      ...(suppliers.length > SUPPLIERS_IN_MENU ? { menu: false as const } : {}),
    },
  ];
}

export function StockView({ query, counts, saved, items, keep, sections, suppliers, low, archived, any, capped, failed, buyer, role, tabs, lang }: {
  query: ViewQuery;
  counts: TabCounts;
  saved: SavedTab[];
  items: MaterialItem[];
  /** the material just received, corrected or counted: its row stays on screen */
  keep?: string;
  sections: MaterialSection[];
  /** every supplier that has a material, by name */
  suppliers: { value: string; label: string }[];
  /** over the whole stock, filters aside */
  low: number;
  archived: number;
  any: boolean;
  capped: boolean;
  failed: boolean;
  /** may order and add materials */
  buyer: boolean;
  role: Role;
  /** Matériaux, Inventaire, Bons de commande, Fournisseurs */
  tabs: ReactNode;
  lang: AdminLang;
}) {
  const t = translator(lang);
  const nav: ViewNav = { spec: stockView, query, path: "/admin/stock", page: "stock" };
  const narrowed = query.q !== "" || Object.keys(query.f).length > 0;

  const title = (s: MaterialSection) => {
    if (query.group === "level") return <span className="text-[13px] font-semibold">{t(STOCK_LABEL.level[s.key as Level])}</span>;
    if (query.group === "kind") return <span className="text-[13px] font-semibold">{t(KIND_LABEL[s.key as MaterialKind])}</span>;
    const only = writeView(stockView, { ...query, f: { ...query.f, supplier: [s.key] }, group: stockView.defaults.group });
    return (
      <>
        <span className="text-[13px] font-semibold">{s.key === "none" ? t(STOCK_LABEL.noSupplier) : s.rows[0].supplier}</span>
        {!query.f.supplier && s.key !== "none" && (
          <Link
            href={`/admin/stock?${only}`}
            className="inline-flex min-h-11 items-center text-xs font-normal text-[var(--color-text-secondary)] underline-offset-2 hover:text-[var(--color-text-primary)] hover:underline md:min-h-0"
            data-only-supplier={s.key}
          >
            {t("Ses matériaux seulement")}
          </Link>
        )}
      </>
    );
  };

  const add = <Link className={primary} href="/admin/stock/new" data-material-new>{t("Ajouter un matériau")}</Link>;
  /** what an empty list says, when one filter alone explains it */
  const nothing = () => {
    const { level, kind } = query.f;
    if (!query.q && Object.keys(query.f).length === 1) {
      if (level?.join() === "low") return t("Rien sous le minimum.");
      if (level?.join() === "archived") return t("Aucun matériau archivé.");
      if (kind?.length === 1) return t("Aucun matériau de type {kind}.", { kind: t(KIND_LABEL[kind[0] as MaterialKind]).toLowerCase() });
    }
    return t("Aucun matériau ne correspond.");
  };

  return (
    <div className="flex flex-col gap-4" data-stock>
      <PageHeader
        title={t("Stock")}
        subtitle={<span data-stock-summary={low}>{low ? t.n(low, "{n} matériau sous le minimum", "{n} matériaux sous le minimum") : failed ? null : t("Rien sous le minimum")}</span>}
        primary={buyer && any ? add : undefined}
        lang={lang}
      />
      {tabs}
      {failed && <p className="alert alert-bad" role="alert">{t("Le stock n'a pas pu être lu. Rechargez la page.")}</p>}
      <ListToolbar
        nav={nav} counts={counts} saved={saved}
        fields={stockFields(t, suppliers)}
        sorts={[{ key: "name", label: t("Nom") }, { key: "left", label: t("Quantité restante") }]}
        searchLabel={t("Matériau ou fournisseur")}
        groupInList
        lang={lang}
      />
      {capped && <p className="text-sm text-[var(--color-text-secondary)]" data-capped>{t("Les 10 000 premiers matériaux, par nom, sont pris en compte.")}</p>}

      {items.length > 0 ? (
        <ViewTable
          nav={nav}
          caption={t("Stock")}
          rows={items}
          sections={query.group ? sections.map((s) => ({ key: s.key, title: title(s), meta: String(s.rows.length), rows: s.rows })) : undefined}
          rowKey={(m) => m.id}
          keep={keep}
          href={(m) => `/admin/stock/${m.id}`}
          lang={lang}
          columns={[
            { key: "name", label: t("Matériau"), sort: "name", cell: (m) => <Name m={m} t={t} /> },
            { key: "supplier", label: t("Fournisseur"), hideOnPhone: true, cell: (m) => m.supplier ?? "—" },
            { key: "left", label: t("Libre"), sort: "left", numeric: true, cell: (m) => <Left m={m} t={t} /> },
            ...(movesFor(role).length ? [{ key: "actions", label: t("Actions"), numeric: true, cell: (m: MaterialItem) => <Actions m={m} buyer={buyer} role={role} t={t} /> } satisfies ViewColumn<MaterialItem>] : []),
          ]}
        />
      ) : any || narrowed ? (
        <ViewEmpty nav={nav} title={nothing()} lang={lang} />
      ) : failed ? null : (
        <FirstRun
          icon="boxes" help="stock" lang={lang} title={t("Aucun matériau.")}
          line={t("Ajoutez vos matériaux (verre, profilés, LED…) avec leur minimum : chaque commande réserve ce qu'elle utilise, et ce qui manque est signalé.")}
          action={buyer ? add : undefined}
        />
      )}

      {/* archived ones stay out of the list: say they exist, one press away */}
      {archived > 0 && !query.f.level && (
        <p className="text-sm">
          <Link className={`${linkLook} inline-flex min-h-11 items-center md:min-h-0`} href="/admin/stock?f=level:archived" data-stock-archived>
            {t.n(archived, "Voir {n} matériau archivé", "Voir {n} matériaux archivés")}
          </Link>
        </p>
      )}
    </div>
  );
}

function Name({ m, t }: { m: MaterialItem; t: T }) {
  return (
    <span className="flex flex-col" data-material={m.id} data-low={m.level === "low" ? "1" : undefined}>
      <span className="flex items-baseline gap-2">
        {m.level === "low" && <span className="size-2 shrink-0 rounded-full bg-[var(--color-icon-error)]" aria-hidden="true" />}
        <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{m.name}</span>
      </span>
      <span className="font-normal text-[var(--color-text-secondary)]">
        {t(KIND_LABEL[m.kind])}{m.variant ? `, ${variantLabel(m.kind, m.variant, t)}` : ""}
        {/* the supplier column is hidden on a phone */}
        {m.supplier && <span className="md:hidden">, {m.supplier}</span>}
      </span>
    </span>
  );
}

function Left({ m, t }: { m: MaterialItem; t: T }) {
  const low = m.level === "low";
  return (
    <span className="flex flex-col">
      <strong className={`font-semibold whitespace-nowrap ${low ? "text-[var(--color-text-error)]" : ""}`} data-available>{qtyLabel(m.left, m.unit, t)}</strong>
      {m.reserved > 0 && <span className="text-[var(--color-text-secondary)]">{t("{qty} réservé", { qty: qtyLabel(m.reserved, m.unit, t) })}</span>}
      {m.min > 0 && <span className="text-[var(--color-text-secondary)]">{t("min. {qty}", { qty: qtyLabel(m.min, m.unit, t) })}</span>}
      {low && <span className="sr-only" data-low-pill>{t("Sous le minimum")}</span>}
    </span>
  );
}

/** above the row's own link, which covers the whole row */
function Actions({ m, buyer, role, t }: { m: MaterialItem; buyer: boolean; role: Role; t: T }) {
  if (m.level === "archived") return null;
  return (
    <span className="relative z-[1] inline-flex items-center justify-end gap-2 max-md:flex-col max-md:items-stretch">
      {m.level === "low" && buyer && (
        <Link
          className={primary}
          href={m.supplierId ? `/admin/stock/commandes/new?fournisseur=${m.supplierId}` : "/admin/stock/commandes/new"}
          aria-label={t("Commander : {name}", { name: m.name })}
          data-order-low
        >
          <ShoppingCart aria-hidden="true" size={16} strokeWidth={1.75} />{t("Commander")}
        </Link>
      )}
      <MoveForm id={m.id} version={m.version} unit={m.unit} name={m.name} role={role} />
    </span>
  );
}
