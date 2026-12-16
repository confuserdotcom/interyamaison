import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import Link from "next/link";
import { cardLook, primaryLook, quietLook } from "@/components/admin/ui";
import { type T, fr } from "@/lib/admin/i18n/core";
import { type ViewQuery, writeView } from "@/lib/admin/views/query";
import type { CsvInvoice } from "@/lib/invoices/csv";
import { invoicesView } from "@/lib/invoices/view";
import { formatMAD } from "@/lib/money";

const MONTHS = [fr("janvier"), fr("février"), fr("mars"), fr("avril"), fr("mai"), fr("juin"), fr("juillet"), fr("août"), fr("septembre"), fr("octobre"), fr("novembre"), fr("décembre")];
/** "2026-12" as "décembre 2026" */
export const monthLabel = (t: T, m: string) => `${t(MONTHS[Number(m.slice(5)) - 1])} ${m.slice(0, 4)}`;

const shift = (m: string, by: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/**
 * One month for the accountant (CON-73): its totals and its exports. They always cover the whole
 * month, whatever state, client or search the list below is narrowed to: they are what the exports
 * hold and what is declared. `rows` comes from `monthInvoices`, the same read as the exports.
 * Stepping to another month also filters the list to it.
 */
export function MonthCard({ t, month, now, query, rows, failed, exporter }: {
  t: T; month: string; now: string; query: ViewQuery; rows: CsvInvoice[]; failed: boolean;
  /** may download the month (`export`) */
  exporter: boolean;
}) {
  const sum = (k: "ht_c" | "vat_c" | "ttc_c") => rows.reduce((s, r) => s + (r.kind === "credit" ? -r[k] : r[k]), 0);
  const invoices = rows.filter((r) => r.kind === "invoice").length, credits = rows.length - invoices;
  const to = (m: string) => `/admin/invoices?${writeView(invoicesView, { ...query, f: { ...query.f, month: [m] } })}`;
  const figure = "flex flex-col max-sm:flex-row max-sm:items-baseline max-sm:justify-between";
  const term = "text-sm text-[var(--color-text-secondary)]";

  return (
    <section className={cardLook} aria-label={t("Totaux du mois")} data-totals>
      <nav className="flex items-center gap-2" aria-label={t("Mois")}>
        <Link className={quietLook} href={to(shift(month, -1))} data-month-prev aria-label={t("Mois précédent")}>
          <ChevronLeft aria-hidden="true" size={16} strokeWidth={1.75} /><span className="max-sm:sr-only">{t("Précédent")}</span>
        </Link>
        <h2 className="min-w-0 flex-1 text-center text-lg font-semibold capitalize sm:flex-none sm:px-2" data-month={month}>{monthLabel(t, month)}</h2>
        {month < now && (
          <Link className={quietLook} href={to(shift(month, 1))} data-month-next aria-label={t("Mois suivant")}>
            <span className="max-sm:sr-only">{t("Suivant")}</span><ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} />
          </Link>
        )}
        {month !== now && <Link className={`${quietLook} max-sm:hidden`} href={to(now)}>{t("Ce mois-ci")}</Link>}
      </nav>
      {failed ? (
        <p className="alert alert-bad" role="alert">{t("La liste n'a pas pu être lue. Rechargez la page.")}</p>
      ) : rows.length === 0 ? (
        <p className={term}>{t("Aucune facture en {month}.", { month: monthLabel(t, month) })}</p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-4 tabular-nums max-sm:grid-cols-1 max-sm:gap-2">
            <div className={figure}>
              <dt className={term}>{t("Total TTC")}</dt>
              <dd className="text-xl font-semibold" data-total-ttc>{formatMAD(sum("ttc_c"))}</dd>
            </div>
            <div className={figure}>
              <dt className={term}>{t("dont TVA")}</dt>
              <dd className="text-xl">{formatMAD(sum("vat_c"))}</dd>
            </div>
            <div className={figure}>
              <dt className={term}>{t("Total HT")}</dt>
              <dd className="text-xl">{formatMAD(sum("ht_c"))}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
            <p className={term}>
              {t.n(invoices, "{n} facture", "{n} factures")}{credits ? `, ${t.n(credits, "{n} avoir déduit", "{n} avoirs déduits")}` : ""}.
            </p>
            {exporter && (
              <div className="flex flex-wrap gap-2">
                <a className={primaryLook} href={`/admin/invoices/export?mois=${month}&zip`} data-export-zip>
                  <Download aria-hidden="true" size={16} strokeWidth={1.75} />{t("PDF et tableau (ZIP)")}
                </a>
                <a className={quietLook} href={`/admin/invoices/export?mois=${month}`} data-export-csv>{t("Tableau seul (CSV)")}</a>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
