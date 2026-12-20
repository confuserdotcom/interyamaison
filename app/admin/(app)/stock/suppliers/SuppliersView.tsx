"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Phone } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { FirstRun, linkLook, PageHeader } from "@/components/admin/ui";
import { ListToolbar, ViewEmpty, ViewTable, type ViewField, type ViewNav } from "@/components/admin/ui/views";
import { type T, translator } from "@/lib/admin/i18n";
import type { AdminLang } from "@/lib/admin/lang";
import { formatPhone } from "@/lib/admin/phone";
import { dayKey, formatDay } from "@/lib/admin/time";
import type { SavedTab, TabCounts } from "@/lib/admin/views/tabs";
import type { ViewQuery } from "@/lib/admin/views/query";
import { KIND_LABEL, MATERIAL_KINDS } from "@/lib/stock/bom";
import { SUPPLIER_LABEL, SUPPLIER_STATES, type SupplierItem, type SupplierSection, type SupplierState, suppliersView } from "@/lib/stock/suppliersView";
import { quiet } from "../ui";
import { SupplierButton } from "./SupplierForm";

const supplierFields = (t: T): ViewField[] => [
  { key: "supplies", label: t(SUPPLIER_LABEL.fields.supplies), options: MATERIAL_KINDS.map((v) => ({ value: v, label: t(KIND_LABEL[v]) })) },
  { key: "state", label: t(SUPPLIER_LABEL.fields.state), options: SUPPLIER_STATES.map((v) => ({ value: v, label: t(SUPPLIER_LABEL.state[v]) })) },
];

export function SuppliersView({ query, counts, saved, items, sections, any, capped, failed, writer, tabs, lang }: {
  query: ViewQuery;
  counts: TabCounts;
  saved: SavedTab[];
  items: SupplierItem[];
  sections: SupplierSection[];
  any: boolean;
  capped: boolean;
  failed: boolean;
  /** may add and change suppliers, and write purchase orders */
  writer: boolean;
  /** Matériaux, Inventaire, Bons de commande, Fournisseurs */
  tabs: ReactNode;
  lang: AdminLang;
}) {
  const t = translator(lang);
  const nav: ViewNav = { spec: suppliersView, query, path: "/admin/stock/suppliers", page: "suppliers" };
  const narrowed = query.q !== "" || Object.keys(query.f).length > 0;
  const onlyInactive = !query.q && Object.keys(query.f).join() === "state" && query.f.state.join() === "inactive";

  return (
    <div className="flex flex-col gap-4" data-suppliers>
      <PageHeader
        title={t("Fournisseurs")}
        subtitle={t("Qui livre quoi, et en combien de jours.")}
        primary={writer && (any || narrowed || failed) ? <SupplierButton label={t("Nouveau fournisseur")} primaryLook /> : undefined}
        lang={lang}
      />
      {tabs}
      {failed && <p className="alert alert-bad" role="alert">{t("Les fournisseurs n'ont pas pu être lus. Rechargez la page.")}</p>}
      <ListToolbar
        nav={nav} counts={counts} saved={saved}
        fields={supplierFields(t)}
        sorts={[{ key: "name", label: t("Nom") }, { key: "last", label: t("Dernier achat") }]}
        searchLabel={t("Nom ou téléphone")}
        groupInList
        lang={lang}
      />
      {capped && <p className="text-sm text-[var(--color-text-secondary)]" data-capped>{t("La liste est trop longue pour être lue en entier : les nombres peuvent être en dessous de la réalité.")}</p>}

      {items.length > 0 ? (
        <ViewTable
          nav={nav}
          caption={t("Fournisseurs")}
          rows={items}
          sections={query.group ? sections.map((s) => ({ key: s.key, title: <span className="text-[13px] font-semibold">{t(SUPPLIER_LABEL.state[s.key as SupplierState])}</span>, meta: String(s.rows.length), rows: s.rows })) : undefined}
          rowKey={(s) => s.id}
          // a supplier has no page of its own: "Modifier" opens it in a sheet
          href={() => null}
          lang={lang}
          columns={[
            { key: "name", label: t("Nom"), sort: "name", cell: (s) => <Name s={s} grouped={query.group === "state"} t={t} /> },
            { key: "supplies", label: t("Fournit"), hideOnPhone: true, cell: (s) => <Supplies s={s} t={t} /> },
            { key: "last", label: t("Dernier achat"), sort: "last", hideOnPhone: true, cell: (s) => <span className="whitespace-nowrap tabular-nums">{s.last ? formatDay(dayKey(s.last)) : "—"}</span> },
            ...(writer ? [{ key: "actions", label: t("Actions"), numeric: true, cell: (s: SupplierItem) => <Actions s={s} t={t} /> }] : []),
          ]}
        />
      ) : any || narrowed ? (
        <ViewEmpty nav={nav} title={onlyInactive ? t("Aucun fournisseur inactif.") : t("Aucun fournisseur ne correspond.")} lang={lang} />
      ) : failed ? null : (
        <FirstRun
          icon="factory" help="stock" lang={lang} title={t("Aucun fournisseur.")}
          line={t("Ajoutez vos fournisseurs et ce qu'ils livrent : un bon de commande part toujours chez l'un d'eux.")}
          action={writer ? <SupplierButton label={t("Nouveau fournisseur")} primaryLook /> : undefined}
        />
      )}
    </div>
  );
}

/** the kinds they supply, and the way to their materials in Stock */
function Supplies({ s, t }: { s: SupplierItem; t: T }) {
  return (
    <span className="flex flex-col" data-supplies={s.supplies.join()}>
      <span>{s.supplies.length ? s.supplies.map((k) => t(KIND_LABEL[k])).join(", ") : "—"}</span>
      {s.materials > 0 && (
        <span>
          <Link className={`${linkLook} inline-flex min-h-11 items-center md:min-h-0`} href={`/admin/stock?f=supplier:${s.id}`} data-supplier-materials>
            {t.n(s.materials, "{n} matériau", "{n} matériaux")}
          </Link>
        </span>
      )}
    </span>
  );
}

function Name({ s, grouped, t }: { s: SupplierItem; grouped: boolean; t: T }) {
  return (
    // the search palette links to `#s-<id>` (admin_search)
    <span className="flex scroll-mt-24 flex-col" id={`s-${s.id}`} data-supplier={s.name}>
      <span className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{s.name}</span>
        {!grouped && !s.active && <Badge label={t("Inactif")} variant="neutral" />}
      </span>
      <span className="font-normal text-[var(--color-text-secondary)] [overflow-wrap:anywhere]">
        {[s.lead_days != null ? t.n(s.lead_days, "{n} jour de délai", "{n} jours de délai") : t("Délai non renseigné"), s.email].filter(Boolean).join(", ")}
      </span>
      {s.phone && (
        <span>
          <a className="inline-flex min-h-11 items-center gap-1.5 font-normal whitespace-nowrap tabular-nums hover:underline md:min-h-6" href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}>
            <Phone aria-hidden="true" size={16} strokeWidth={1.75} />{formatPhone(s.phone)}
          </a>
        </span>
      )}
      {/* on a phone the two columns after this one are hidden */}
      <span className="flex flex-col font-normal text-[var(--color-text-secondary)] md:hidden">
        {(s.supplies.length > 0 || s.materials > 0) && <Supplies s={s} t={t} />}
        {s.last && <span>{t("Dernier achat le {date}", { date: formatDay(dayKey(s.last)) })}</span>}
      </span>
    </span>
  );
}

function Actions({ s, t }: { s: SupplierItem; t: T }) {
  return (
    <span className="inline-flex items-center justify-end gap-2 max-md:flex-col max-md:items-stretch">
      {s.active && <Link className={quiet} href={`/admin/stock/commandes/new?fournisseur=${s.id}`} data-supplier-order>{t("Préparer un bon")}</Link>}
      <SupplierButton
        label={t("Modifier")}
        v={{ id: s.id, version: s.version, name: s.name, phone: s.phone ?? "", email: s.email ?? "", lead: s.lead_days?.toString() ?? "", note: s.note ?? "", active: s.active }}
      />
    </span>
  );
}
