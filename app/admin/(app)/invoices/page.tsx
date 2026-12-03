import { Download, FileText } from "lucide-react";
import Link from "next/link";
import { todayLocal } from "@/lib/admin/time";
import { can } from "@/lib/admin/permissions/matrix";
import { requireCan } from "@/lib/auth/session";
import { monthRange } from "@/lib/invoices/csv";
import { formatMAD } from "@/lib/money";
import { supabaseServer } from "@/lib/supabase/server";
import { monthInvoices } from "./rows";

export const metadata = { title: "Factures" };

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const label = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const shift = (m: string, by: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const day = (d: string) => d.split("-").reverse().join("/");

export default async function Invoices({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  const me = await requireCan("invoices.read");
  const sp = await searchParams;
  const now = todayLocal().slice(0, 7);
  const m = monthRange(sp.mois) ?? monthRange(now)!;
  const sb = await supabaseServer();
  const { rows, error } = await monthInvoices(sb, m.from, m.to);
  const sum = (k: "ht_c" | "vat_c" | "ttc_c") => rows.reduce((t, r) => t + (r.kind === "credit" ? -r[k] : r[k]), 0);
  const invoices = rows.filter((r) => r.kind === "invoice").length, credits = rows.length - invoices;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Factures</h1>
          <p className="meta">Factures et avoirs émis, mois par mois, pour la comptabilité.</p>
        </div>
      </header>

      <nav className="row" aria-label="Mois">
        <Link className="btn btn-quiet btn-small" href={`/admin/invoices?mois=${shift(m.month, -1)}`} data-month-prev>Mois précédent</Link>
        <h2 className="month-title" data-month={m.month}>{label(m.month)}</h2>
        {m.month < now && <Link className="btn btn-quiet btn-small" href={`/admin/invoices?mois=${shift(m.month, 1)}`}>Mois suivant</Link>}
      </nav>

      {error ? (
        <p className="alert alert-bad" role="alert">La liste n&apos;a pas pu être lue. Rechargez la page.</p>
      ) : rows.length === 0 ? (
        <p className="card empty">
          <FileText aria-hidden="true" strokeWidth={1.75} />
          <span>Aucune facture en {label(m.month)}. Une facture se fait depuis la fiche d&apos;une commande.</span>
        </p>
      ) : (
        <>
          <section className="card stack-s" aria-label="Totaux du mois" data-totals>
            <p><strong>{formatMAD(sum("ttc_c"))} TTC</strong> <span className="meta">dont TVA {formatMAD(sum("vat_c"))}, HT {formatMAD(sum("ht_c"))}</span></p>
            <p className="meta">{invoices} facture{invoices > 1 ? "s" : ""}{credits ? `, ${credits} avoir${credits > 1 ? "s" : ""} déduit${credits > 1 ? "s" : ""}` : ""}.</p>
            {can(me.role, "export") && (
              <div className="row">
                <a className="btn btn-small" href={`/admin/invoices/export?mois=${m.month}&zip`} data-export-zip>
                  <Download aria-hidden="true" strokeWidth={1.75} /> PDF et tableau (ZIP)
                </a>
                <a className="btn btn-quiet btn-small" href={`/admin/invoices/export?mois=${m.month}`} data-export-csv>Tableau seul (CSV)</a>
              </div>
            )}
          </section>
          <ul className="list">
            {rows.map((r) => (
              <li key={r.number} data-invoice-row={r.number}>
                <div className="list-main">
                  <span className="who">
                    <strong>{r.kind === "credit" ? "Avoir" : "Facture"} {r.number}</strong>
                    <span className="meta">
                      {r.buyer}, le {day(r.issued_on)}, commande{" "}
                      <Link className="link" href={`/admin/orders/${r.order}`}>{r.order}</Link>
                      {r.credits ? `. Annule ${r.credits}` : ""}
                    </span>
                  </span>
                  <span className={r.kind === "credit" ? "meta" : undefined}>{r.kind === "credit" ? "−" : ""}{formatMAD(r.ttc_c)}</span>
                </div>
                <a className="btn btn-quiet btn-small" href={`/admin/invoices/${r.number}/pdf`} target="_blank" rel="noopener">PDF</a>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
