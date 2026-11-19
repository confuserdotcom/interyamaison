import "server-only";
import path from "node:path";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatMAD } from "@/lib/money";
import { type Line, lineTotal, totals } from "@/lib/quotes/lines";

/** everything the quote PDF shows; the caller reads it from the database */
export type QuotePdfData = {
  number: string;
  lang: string;
  issuedOn: string; // YYYY-MM-DD
  validUntil: string | null;
  leadTime: string | null;
  note: string | null;
  depositPct: number;
  lines: Line[];
  client: { name: string; phone: string | null; email: string | null; city: string | null };
  atelier: { name: string; street: string | null; city: string; phones: string[]; email: string };
};

const dir = path.join(process.cwd(), "lib/pdf/fonts");
let registered = false;
function fonts() {
  if (registered) return;
  Font.register({ family: "Cormorant", fonts: [
    { src: path.join(dir, "CormorantGaramond-500.ttf"), fontWeight: 500 },
    { src: path.join(dir, "CormorantGaramond-600.ttf"), fontWeight: 600 },
  ] });
  Font.register({ family: "Manrope", fonts: [
    { src: path.join(dir, "Manrope-400.ttf"), fontWeight: 400 },
    { src: path.join(dir, "Manrope-600.ttf"), fontWeight: 600 },
  ] });
  // words are never cut with a hyphen in a quote
  Font.registerHyphenationCallback((w) => [w]);
  registered = true;
}

const WORDS = {
  fr: {
    quote: "Devis", date: "Date", valid: "Valable jusqu'au", from: "Atelier", to: "Pour",
    what: "Désignation", qty: "Qté", unit: "Prix unitaire", amount: "Montant", discount: "remise",
    items: "Articles", fees: "Livraison et pose", total: "Total TTC", deposit: "Acompte à la commande", rest: "Reste à la livraison",
    lead: "Délai", note: "Message", tax: "Prix en dirhams marocains, toutes taxes comprises.", page: "Page",
  },
  en: {
    quote: "Quote", date: "Date", valid: "Valid until", from: "Workshop", to: "For",
    what: "Description", qty: "Qty", unit: "Unit price", amount: "Amount", discount: "discount",
    items: "Items", fees: "Delivery and fitting", total: "Total incl. tax", deposit: "Deposit on order", rest: "Balance on delivery",
    lead: "Lead time", note: "Message", tax: "Prices in Moroccan dirhams, all taxes included.", page: "Page",
  },
} as const;

const day = (d: string) => d.split("-").reverse().join("/");
// the PDF renderer draws the narrow no-break space of formatMAD as a fraction slash: a plain no-break space instead
const mad = (c: number) => formatMAD(c).replace(/\u202f/g, "\u00a0");

const INK = "#2b2420", BRASS = "#7a5c33", RULE = "#d9d2c7", MUTED = "#6b625a";
const s = StyleSheet.create({
  page: { paddingTop: 48, paddingBottom: 56, paddingHorizontal: 48, fontFamily: "Manrope", fontSize: 9.5, color: INK, lineHeight: 1.45 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: BRASS },
  mark: { fontFamily: "Cormorant", fontWeight: 600, fontSize: 30, lineHeight: 1.2, color: BRASS, letterSpacing: 1 },
  title: { fontFamily: "Cormorant", fontWeight: 500, fontSize: 24, lineHeight: 1.2, textAlign: "right", marginBottom: 2 },
  meta: { color: MUTED, fontSize: 9, textAlign: "right" },
  parties: { flexDirection: "row", gap: 24, marginTop: 20, marginBottom: 22 },
  party: { flex: 1 },
  label: { color: MUTED, fontSize: 8.5, marginBottom: 3 },
  strong: { fontWeight: 600 },
  th: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: INK, paddingBottom: 5, color: MUTED, fontSize: 8.5 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: RULE, paddingVertical: 8 },
  cWhat: { flex: 1, paddingRight: 10 },
  cQty: { width: 34, textAlign: "right" },
  cUnit: { width: 86, textAlign: "right" },
  cAmount: { width: 92, textAlign: "right" },
  detail: { color: MUTED, fontSize: 8.5, marginTop: 2 },
  totals: { marginTop: 14, marginLeft: "auto", width: 250 },
  trow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  total: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, marginTop: 4, borderTopWidth: 1, borderTopColor: INK, fontWeight: 600, fontSize: 11 },
  tax: { color: MUTED, fontSize: 8, marginTop: 6, textAlign: "right" },
  terms: { marginTop: 18, gap: 6 },
  // placed from the top: with embedded fonts, a dynamic text placed from the bottom is dropped by the renderer
  foot: { position: "absolute", top: 842 - 40, left: 48, color: MUTED, fontSize: 8 },
});

export function QuotePdf({ d }: { d: QuotePdfData }) {
  const w = d.lang === "en" ? WORDS.en : WORDS.fr;
  const t = totals(d.lines, d.depositPct);
  const a = d.atelier, c = d.client;
  return (
    <Document title={`${w.quote} ${d.number}`} author={a.name} creator={a.name} producer={a.name} language={d.lang === "en" ? "en" : "fr"}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <Text style={s.mark}>{a.name}</Text>
          <View>
            <Text style={s.title}>{w.quote} {d.number}</Text>
            <Text style={s.meta}>{w.date} : {day(d.issuedOn)}{d.validUntil ? `   ${w.valid} ${day(d.validUntil)}` : ""}</Text>
          </View>
        </View>

        <View style={s.parties}>
          <View style={s.party}>
            <Text style={s.label}>{w.from}</Text>
            <Text style={s.strong}>{a.name}</Text>
            {a.street && <Text>{a.street}</Text>}
            <Text>{a.city}</Text>
            {a.phones.map((p) => <Text key={p}>{p}</Text>)}
            <Text>{a.email}</Text>
          </View>
          <View style={s.party}>
            <Text style={s.label}>{w.to}</Text>
            <Text style={s.strong}>{c.name}</Text>
            {c.city && <Text>{c.city}</Text>}
            {c.phone && <Text>{c.phone}</Text>}
            {c.email && <Text>{c.email}</Text>}
          </View>
        </View>

        <View>
        <View style={s.th} fixed>
          <Text style={s.cWhat}>{w.what}</Text>
          <Text style={s.cQty}>{w.qty}</Text>
          <Text style={s.cUnit}>{w.unit}</Text>
          <Text style={s.cAmount}>{w.amount}</Text>
        </View>
        {d.lines.map((l, i) => (
          <View key={l.id ?? i} style={s.tr} wrap={false}>
            <View style={s.cWhat}>
              <Text style={s.strong}>{l.label}</Text>
              {l.detail && <Text style={s.detail}>{l.detail}</Text>}
              {l.discount_c > 0 && <Text style={s.detail}>{w.discount} {mad(l.discount_c)}</Text>}
            </View>
            <Text style={s.cQty}>{l.qty}</Text>
            <Text style={s.cUnit}>{mad(l.unit_c)}</Text>
            <Text style={s.cAmount}>{mad(lineTotal(l))}</Text>
          </View>
        ))}
        </View>

        <View style={s.totals} wrap={false}>
          {t.fees > 0 && <View style={s.trow}><Text>{w.items}</Text><Text>{mad(t.items)}</Text></View>}
          {t.fees > 0 && <View style={s.trow}><Text>{w.fees}</Text><Text>{mad(t.fees)}</Text></View>}
          <View style={s.total}><Text>{w.total}</Text><Text>{mad(t.total)}</Text></View>
          {t.deposit > 0 && <View style={s.trow}><Text>{w.deposit} ({d.depositPct} %)</Text><Text>{mad(t.deposit)}</Text></View>}
          {t.deposit > 0 && <View style={s.trow}><Text>{w.rest}</Text><Text>{mad(t.total - t.deposit)}</Text></View>}
          <Text style={s.tax}>{w.tax}</Text>
        </View>

        <View style={s.terms} wrap={false}>
          {d.leadTime && <Text><Text style={s.strong}>{w.lead} : </Text>{d.leadTime}</Text>}
          {d.note && <Text><Text style={s.strong}>{w.note} : </Text>{d.note}</Text>}
        </View>

        <Text style={s.foot} fixed render={({ pageNumber, totalPages }) =>
          `${a.name}, ${a.city}   ${d.number}${totalPages > 1 ? `   ${w.page} ${pageNumber} / ${totalPages}` : ""}`} />
      </Page>
    </Document>
  );
}

/** the quote as a PDF file */
export async function quotePdf(d: QuotePdfData): Promise<Buffer> {
  fonts();
  return renderToBuffer(<QuotePdf d={d} />);
}

