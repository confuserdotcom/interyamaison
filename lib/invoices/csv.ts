/** The month's invoices as a CSV the accountant opens in Excel: French layout, semicolons, decimal commas. */
export type CsvInvoice = {
  number: string; kind: "invoice" | "credit"; issued_on: string; order: string; buyer: string; ice: string | null;
  ht_c: number; vat_c: number; ttc_c: number; credits: string | null; reason: string | null;
};

const HEAD = ["Numéro", "Type", "Date", "Commande", "Client", "ICE client", "Total HT", "TVA", "Total TTC", "Annule", "Motif"];
// a credit note counts against the month: negative amounts, so the columns sum to what was really invoiced
const amount = (c: number, sign: number) => (sign * c / 100).toFixed(2).replace(".", ",");
const cell = (v: string) => (/[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
// a cell that starts like a formula would run in Excel: quote it as text
const safe = (v: string) => cell(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export function invoicesCsv(rows: CsvInvoice[]): string {
  const lines = rows.map((r) => {
    const s = r.kind === "credit" ? -1 : 1;
    return [
      r.number, r.kind === "credit" ? "Avoir" : "Facture", r.issued_on.split("-").reverse().join("/"), r.order, safe(r.buyer), r.ice ?? "",
      amount(r.ht_c, s), amount(r.vat_c, s), amount(r.ttc_c, s), r.credits ?? "", safe(r.reason ?? ""),
    ].join(";");
  });
  // the byte order mark tells Excel it is UTF-8: accents survive
  return "﻿" + [HEAD.join(";"), ...lines].join("\r\n") + "\r\n";
}

/** "2026-12" to its first and last day; null when it isn't a month */
export function monthRange(m: string | null | undefined): { from: string; to: string; month: string } | null {
  if (!m || !/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) return null;
  const [y, mo] = m.split("-").map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { from: `${m}-01`, to: `${m}-${String(last).padStart(2, "0")}`, month: m };
}
