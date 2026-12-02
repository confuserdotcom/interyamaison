import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { amountInWords } from "@/lib/invoices/words";
import { formatMAD } from "@/lib/money";
import { fonts } from "./register";

export type InvoiceSeller = {
  name: string; form?: string | null; address: string; ice: string; if: string; rc: string; patente: string;
  footer?: string | null; trade?: string | null; email?: string | null; phones?: string[] | null; city?: string | null;
};
export type InvoiceBuyer = { name: string; address?: string | null; ice?: string | null; city?: string | null };
export type InvoiceLine = { position: number; label: string; detail: string | null; qty: number; unit_ht_c: number; discount_ht_c: number; vat_bp: number; ht_c: number; vat_c: number; ttc_c: number };

/** an issued invoice or credit note, exactly as stored */
export type InvoicePdfData = {
  number: string;
  kind: "invoice" | "credit";
  lang: string;
  issuedOn: string; // YYYY-MM-DD
  orderNumber: string;
  // a credit note: the invoice it cancels, and why
  credits?: { number: string; issuedOn: string } | null;
  reason?: string | null;
  // an invoice for one payment: how it was paid
  method?: string | null;
  seller: InvoiceSeller;
  buyer: InvoiceBuyer;
  lines: InvoiceLine[];
  ht_c: number; vat_c: number; ttc_c: number; paid_c: number;
};

const WORDS = {
  fr: {
    invoice: "Facture", credit: "Avoir", date: "Date", order: "Commande", seller: "Vendeur", buyer: "Client",
    what: "Désignation", qty: "Qté", unit: "P.U. HT", vat: "TVA", amount: "Montant HT", discount: "remise HT",
    ht: "Total HT", vatOf: "TVA", ttc: "Total TTC", paid: "Déjà réglé", left: "Reste à payer", method: "Mode de paiement",
    cancels: "Annule la facture", of: "du", reason: "Motif",
    stopInvoice: "Arrêtée la présente facture à la somme de", stopCredit: "Arrêté le présent avoir à la somme de", incl: "toutes taxes comprises",
    page: "Page", capital: "",
  },
  en: {
    invoice: "Invoice", credit: "Credit note", date: "Date", order: "Order", seller: "Seller", buyer: "Customer",
    what: "Description", qty: "Qty", unit: "Unit excl. VAT", vat: "VAT", amount: "Amount excl. VAT", discount: "discount excl. VAT",
    ht: "Total excl. VAT", vatOf: "VAT", ttc: "Total incl. VAT", paid: "Already paid", left: "Left to pay", method: "Payment method",
    cancels: "Cancels invoice", of: "of", reason: "Reason",
    stopInvoice: "This invoice amounts to", stopCredit: "This credit note amounts to", incl: "all taxes included",
    page: "Page", capital: "",
  },
} as const;

export const METHODS: Record<string, { fr: string; en: string }> = {
  transfer: { fr: "Virement", en: "Bank transfer" }, cash: { fr: "Espèces", en: "Cash" },
  card_terminal: { fr: "Carte bancaire (TPE)", en: "Card" }, cheque: { fr: "Chèque", en: "Cheque" },
  cod: { fr: "Paiement à la livraison", en: "Cash on delivery" }, cmi: { fr: "Paiement en ligne (CMI)", en: "Online payment (CMI)" },
};

const day = (d: string) => d.split("-").reverse().join("/");
// the PDF renderer draws the narrow no-break space of formatMAD as a fraction slash: a plain no-break space instead
const mad = (c: number) => formatMAD(c).replace(/ /g, " ");
const pct = (bp: number) => `${(bp / 100).toLocaleString("fr-FR")} %`;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const INK = "#2b2420", BRASS = "#7a5c33", RULE = "#d9d2c7", MUTED = "#6b625a";
const s = StyleSheet.create({
  page: { paddingTop: 48, paddingBottom: 72, paddingHorizontal: 48, fontFamily: "Manrope", fontSize: 9.5, color: INK, lineHeight: 1.45 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: BRASS },
  mark: { fontFamily: "Cormorant", fontWeight: 600, fontSize: 30, lineHeight: 1.2, color: BRASS, letterSpacing: 1 },
  title: { fontFamily: "Cormorant", fontWeight: 500, fontSize: 24, lineHeight: 1.2, textAlign: "right", marginBottom: 2 },
  meta: { color: MUTED, fontSize: 9, textAlign: "right" },
  parties: { flexDirection: "row", gap: 24, marginTop: 20, marginBottom: 16 },
  party: { flex: 1 },
  label: { color: MUTED, fontSize: 8.5, marginBottom: 3 },
  strong: { fontWeight: 600 },
  ids: { color: MUTED, fontSize: 8.5, marginTop: 3 },
  idsNext: { color: MUTED, fontSize: 8.5 },
  ref: { marginBottom: 14, padding: 8, borderWidth: 0.5, borderColor: BRASS, gap: 2 },
  th: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: INK, paddingBottom: 5, color: MUTED, fontSize: 8.5 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: RULE, paddingVertical: 8 },
  cWhat: { flex: 1, paddingRight: 10 },
  cQty: { width: 30, textAlign: "right" },
  cUnit: { width: 78, textAlign: "right" },
  cVat: { width: 40, textAlign: "right" },
  cAmount: { width: 84, textAlign: "right" },
  detail: { color: MUTED, fontSize: 8.5, marginTop: 2 },
  totals: { marginTop: 14, marginLeft: "auto", width: 250 },
  trow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  total: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, marginTop: 4, borderTopWidth: 1, borderTopColor: INK, fontWeight: 600, fontSize: 11 },
  words: { marginTop: 18 },
  // placed from the top: with embedded fonts, a dynamic text placed from the bottom is dropped by the renderer
  foot: { position: "absolute", top: 842 - 58, left: 48, right: 48, color: MUTED, fontSize: 7.5, textAlign: "center", borderTopWidth: 0.5, borderTopColor: RULE, paddingTop: 6 },
});

export function InvoicePdf({ d }: { d: InvoicePdfData }) {
  const en = d.lang === "en";
  const w = en ? WORDS.en : WORDS.fr;
  const title = d.kind === "credit" ? w.credit : w.invoice;
  const se = d.seller, b = d.buyer;
  const mark = se.trade || se.name;
  const ids1 = `ICE ${se.ice}   IF ${se.if}`, ids2 = `RC ${se.rc}   Patente ${se.patente}`;
  const vats = [...new Set(d.lines.map((l) => l.vat_bp))];
  const left = d.ttc_c - d.paid_c;
  const method = d.method ? METHODS[d.method]?.[en ? "en" : "fr"] ?? d.method : null;
  return (
    <Document title={`${title} ${d.number}`} author={se.name} creator={se.name} producer={se.name} language={en ? "en" : "fr"}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <Text style={s.mark}>{mark}</Text>
          <View>
            <Text style={s.title}>{title} {d.number}</Text>
            <Text style={s.meta}>{w.date} : {day(d.issuedOn)}   {w.order} {d.orderNumber}</Text>
          </View>
        </View>

        <View style={s.parties}>
          <View style={s.party}>
            <Text style={s.label}>{w.seller}</Text>
            <Text style={s.strong}>{se.name}</Text>
            {se.form && <Text>{se.form}</Text>}
            <Text>{se.address}</Text>
            {se.phones?.[0] && <Text>{se.phones[0]}</Text>}
            {se.email && <Text>{se.email}</Text>}
            <Text style={s.ids}>{ids1}</Text>
            <Text style={s.idsNext}>{ids2}</Text>
          </View>
          <View style={s.party}>
            <Text style={s.label}>{w.buyer}</Text>
            <Text style={s.strong}>{b.name}</Text>
            {b.address ? <Text>{b.address}</Text> : b.city ? <Text>{b.city}</Text> : null}
            {b.ice && <Text style={s.ids}>ICE {b.ice}</Text>}
          </View>
        </View>

        {d.kind === "credit" && d.credits && (
          <View style={s.ref}>
            <Text><Text style={s.strong}>{w.cancels} {d.credits.number}</Text> {w.of} {day(d.credits.issuedOn)}</Text>
            {d.reason && <Text>{w.reason} : {d.reason}</Text>}
          </View>
        )}

        <View>
          <View style={s.th} fixed>
            <Text style={s.cWhat}>{w.what}</Text>
            <Text style={s.cQty}>{w.qty}</Text>
            <Text style={s.cUnit}>{w.unit}</Text>
            <Text style={s.cVat}>{w.vat}</Text>
            <Text style={s.cAmount}>{w.amount}</Text>
          </View>
          {d.lines.map((l) => (
            <View key={l.position} style={s.tr} wrap={false}>
              <View style={s.cWhat}>
                <Text style={s.strong}>{l.label}</Text>
                {l.detail && <Text style={s.detail}>{l.detail}</Text>}
                {l.discount_ht_c > 0 && <Text style={s.detail}>{w.discount} {mad(l.discount_ht_c)}</Text>}
              </View>
              <Text style={s.cQty}>{l.qty}</Text>
              <Text style={s.cUnit}>{mad(l.unit_ht_c)}</Text>
              <Text style={s.cVat}>{pct(l.vat_bp)}</Text>
              <Text style={s.cAmount}>{mad(l.ht_c)}</Text>
            </View>
          ))}
        </View>

        <View style={s.totals} wrap={false}>
          <View style={s.trow}><Text>{w.ht}</Text><Text>{mad(d.ht_c)}</Text></View>
          <View style={s.trow}><Text>{w.vatOf}{vats.length === 1 ? ` ${pct(vats[0])}` : ""}</Text><Text>{mad(d.vat_c)}</Text></View>
          <View style={s.total}><Text>{w.ttc}</Text><Text>{mad(d.ttc_c)}</Text></View>
          {d.kind === "invoice" && method && <View style={s.trow}><Text>{w.method}</Text><Text>{method}</Text></View>}
          {/* a whole-order invoice says what was already paid and what is left */}
          {d.kind === "invoice" && !method && d.paid_c > 0 && <View style={s.trow}><Text>{w.paid}</Text><Text>{mad(Math.min(d.paid_c, d.ttc_c))}</Text></View>}
          {d.kind === "invoice" && !method && d.paid_c > 0 && <View style={s.trow}><Text>{w.left}</Text><Text>{mad(Math.max(left, 0))}</Text></View>}
        </View>

        <View style={s.words} wrap={false}>
          <Text>{d.kind === "credit" ? w.stopCredit : w.stopInvoice} :</Text>
          <Text style={s.strong}>{cap(amountInWords(d.ttc_c, d.lang))}, {w.incl}.</Text>
        </View>

        <View style={s.foot} fixed>
          <Text>{[se.name, se.form, se.address].filter(Boolean).join(" · ")}</Text>
          <Text>{ids1}   {ids2}</Text>
          {se.footer && <Text>{se.footer}</Text>}
          <Text render={({ pageNumber, totalPages }) => (totalPages > 1 ? `${d.number}   ${w.page} ${pageNumber} / ${totalPages}` : d.number)} />
        </View>
      </Page>
    </Document>
  );
}

/** the invoice or credit note as a PDF file */
export async function invoicePdf(d: InvoicePdfData): Promise<Buffer> {
  fonts();
  return renderToBuffer(<InvoicePdf d={d} />);
}
