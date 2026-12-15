import { adminT } from "@/lib/admin/lang-server";
import type { T } from "@/lib/admin/i18n";
import { fr } from "@/lib/admin/i18n/core";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import Link from "next/link";
import { Badge } from "@astryxdesign/core/Badge";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { PageHeader, cardLook, chipLook, chipRowLook, primaryLook, quietLook } from "@/components/admin/ui";
import { todayLocal } from "@/lib/admin/time";
import { can } from "@/lib/admin/permissions/matrix";
import { requireCan } from "@/lib/auth/session";
import { monthRange } from "@/lib/invoices/csv";
import { formatMAD } from "@/lib/money";
import { supabaseServer } from "@/lib/supabase/server";
import { monthInvoices } from "./rows";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Factures") };
}

const MONTHS = [fr("janvier"), fr("février"), fr("mars"), fr("avril"), fr("mai"), fr("juin"), fr("juillet"), fr("août"), fr("septembre"), fr("octobre"), fr("novembre"), fr("décembre")];
const label = (t: T, m: string) => `${t(MONTHS[Number(m.slice(5)) - 1])} ${m.slice(0, 4)}`;
const shift = (m: string, by: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const day = (d: string) => d.split("-").reverse().join("/");

/** ?type= narrows the list; the address word is French, like ?mois= */
const KINDS = { facture: "invoice", avoir: "credit" } as const;
type KindKey = keyof typeof KINDS;

/**
 * The month's invoices and credit notes, for the accountant (CON-73). The totals always cover the
 * whole month, whatever chip is chosen: they are what the exports hold and what is declared.
 */
export default async function Invoices({ searchParams }: { searchParams: Promise<{ mois?: string; type?: string }> }) {
  const t = await adminT();
  const me = await requireCan("invoices.read");
  const sp = await searchParams;
  const now = todayLocal().slice(0, 7);
  const m = monthRange(sp.mois) ?? monthRange(now)!;
  const kind: KindKey | "" = sp.type === "facture" || sp.type === "avoir" ? sp.type : "";
  const sb = await supabaseServer();
  const { rows, error } = await monthInvoices(sb, m.from, m.to);
  const sum = (k: "ht_c" | "vat_c" | "ttc_c") => rows.reduce((s, r) => s + (r.kind === "credit" ? -r[k] : r[k]), 0);
  const invoices = rows.filter((r) => r.kind === "invoice").length, credits = rows.length - invoices;
  const shown = kind ? rows.filter((r) => r.kind === KINDS[kind]) : rows;
  const href = (to: { mois?: string; type?: string }) => {
    const q = new URLSearchParams();
    const mois = to.mois ?? m.month;
    if (mois !== now) q.set("mois", mois);
    const ty = "type" in to ? to.type : kind;
    if (ty) q.set("type", ty);
    const s = q.toString();
    return s ? `/admin/invoices?${s}` : "/admin/invoices";
  };
  const exporter = can(me.role, "export");

  return (
    <>
      <PageHeader title={t("Factures")} subtitle={t("Factures et avoirs émis, mois par mois, pour la comptabilité.")} />

      <nav className="flex items-center gap-2 pb-4" aria-label={t("Mois")}>
        <Link className={quietLook} href={href({ mois: shift(m.month, -1) })} data-month-prev aria-label={t("Mois précédent")}>
          <ChevronLeft aria-hidden="true" size={16} strokeWidth={1.75} /><span className="max-sm:sr-only">{t("Précédent")}</span>
        </Link>
        <h2 className="min-w-0 flex-1 text-center text-lg font-semibold capitalize sm:flex-none sm:px-2" data-month={m.month}>{label(t, m.month)}</h2>
        {m.month < now ? (
          <Link className={quietLook} href={href({ mois: shift(m.month, 1) })} data-month-next aria-label={t("Mois suivant")}>
            <span className="max-sm:sr-only">{t("Suivant")}</span><ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} />
          </Link>
        ) : null}
        {m.month !== now && <Link className={`${quietLook} max-sm:hidden`} href={href({ mois: now })}>{t("Ce mois-ci")}</Link>}
      </nav>

      {error ? (
        <p className="alert alert-bad" role="alert">{t("La liste n'a pas pu être lue. Rechargez la page.")}</p>
      ) : rows.length === 0 ? (
        <div data-invoices-empty>
          <EmptyState headingLevel={2} title={t("Aucune facture en {month}.", { month: label(t, m.month) })} description={t("Une facture se fait depuis la fiche d'une commande, onglet Paiements.")} />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <section className={cardLook} aria-label={t("Totaux du mois")} data-totals>
            <dl className="grid grid-cols-3 gap-4 tabular-nums max-sm:grid-cols-1 max-sm:gap-2">
              <div className="flex flex-col max-sm:flex-row max-sm:items-baseline max-sm:justify-between">
                <dt className="text-sm text-[var(--color-text-secondary)]">{t("Total TTC")}</dt>
                <dd className="text-xl font-semibold" data-total-ttc>{formatMAD(sum("ttc_c"))}</dd>
              </div>
              <div className="flex flex-col max-sm:flex-row max-sm:items-baseline max-sm:justify-between">
                <dt className="text-sm text-[var(--color-text-secondary)]">{t("dont TVA")}</dt>
                <dd className="text-xl">{formatMAD(sum("vat_c"))}</dd>
              </div>
              <div className="flex flex-col max-sm:flex-row max-sm:items-baseline max-sm:justify-between">
                <dt className="text-sm text-[var(--color-text-secondary)]">{t("Total HT")}</dt>
                <dd className="text-xl">{formatMAD(sum("ht_c"))}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
              <p className="text-sm text-[var(--color-text-secondary)]">
                {t.n(invoices, "{n} facture", "{n} factures")}{credits ? `, ${t.n(credits, "{n} avoir déduit", "{n} avoirs déduits")}` : ""}.
              </p>
              {exporter && (
                <div className="flex flex-wrap gap-2">
                  <a className={primaryLook} href={`/admin/invoices/export?mois=${m.month}&zip`} data-export-zip>
                    <Download aria-hidden="true" size={16} strokeWidth={1.75} />{t("PDF et tableau (ZIP)")}
                  </a>
                  <a className={quietLook} href={`/admin/invoices/export?mois=${m.month}`} data-export-csv>{t("Tableau seul (CSV)")}</a>
                </div>
              )}
            </div>
          </section>

          {credits > 0 && (
            <nav aria-label={t("Type")} className={chipRowLook} data-kind-chips>
              <Link className={chipLook(!kind)} href={href({ type: "" })} aria-current={!kind ? "page" : undefined}>
                {t("Tout")}<span className="tabular-nums text-[var(--color-text-secondary)]">{rows.length}</span>
              </Link>
              <Link className={chipLook(kind === "facture")} href={href({ type: "facture" })} aria-current={kind === "facture" ? "page" : undefined}>
                {t("Factures")}<span className="tabular-nums text-[var(--color-text-secondary)]">{invoices}</span>
              </Link>
              <Link className={chipLook(kind === "avoir")} href={href({ type: "avoir" })} aria-current={kind === "avoir" ? "page" : undefined}>
                {t("Avoirs")}<span className="tabular-nums text-[var(--color-text-secondary)]">{credits}</span>
              </Link>
            </nav>
          )}

          <ul className={`${cardLook} gap-0! p-0! divide-y divide-[var(--color-border)]`} aria-label={t("Factures de {month}", { month: label(t, m.month) })}>
            {shown.map((r) => (
              <li key={r.number} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3" data-invoice-row={r.number}>
                <span className="flex min-w-0 flex-1 basis-64 flex-col">
                  <span className="flex items-center gap-2">
                    <strong className="font-semibold tabular-nums">{r.number}</strong>
                    {r.kind === "credit" && <Badge variant="purple" label={t("Avoir")} />}
                  </span>
                  <span className="truncate text-sm text-[var(--color-text-secondary)]">
                    {t("{buyer}, le {date}, commande", { buyer: r.buyer, date: day(r.issued_on) })}{" "}
                    <Link className="underline underline-offset-2 hover:text-[var(--color-text-primary)]" href={`/admin/orders/${r.order}`}>{r.order}</Link>
                    {r.credits ? `. ${t("Annule {number}", { number: r.credits })}` : ""}

                  </span>
                </span>
                <span className={`ms-auto text-end font-medium tabular-nums ${r.kind === "credit" ? "text-[var(--color-text-secondary)]" : ""}`}>
                  {r.kind === "credit" ? "−" : ""}{formatMAD(r.ttc_c)}
                </span>
                <a className={quietLook} href={`/admin/invoices/${r.number}/pdf`} target="_blank" rel="noopener" aria-label={`PDF ${r.number}`}>PDF</a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
