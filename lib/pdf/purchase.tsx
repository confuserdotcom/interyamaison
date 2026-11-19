import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatMAD } from "@/lib/money";
import { type Unit, qtyLabel } from "@/lib/stock/bom";
import { purchaseTotal } from "@/lib/stock/purchase";
import { fonts } from "./register";

/** everything a purchase order shows; the caller reads it from the database (manager only) */
export type PurchasePdfData = {
  number: string;
  issuedOn: string; // YYYY-MM-DD
  expectedOn: string | null;
  note: string | null;
  supplier: { name: string; phone: string | null; email: string | null };
  lines: { name: string; qty: number; unit: Unit; unit_cost_c: number | null }[];
  atelier: { name: string; street: string; city: string; phones: string[]; email: string };
};

const day = (d: string) => d.split("-").reverse().join("/");
// the PDF renderer draws formatMAD's narrow no-break space as a slash: a plain no-break space instead
const mad = (c: number) => formatMAD(c).replace(/ /g, " ");
const qty = (q: number, u: Unit) => qtyLabel(q, u).replace(/ /g, " ");

const INK = "#2b2420", BRASS = "#7a5c33", RULE = "#d9d2c7", MUTED = "#6b625a";
const s = StyleSheet.create({
  page: { paddingTop: 44, paddingBottom: 56, paddingHorizontal: 44, fontFamily: "Manrope", fontSize: 10.5, color: INK, lineHeight: 1.4 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: BRASS },
  mark: { fontFamily: "Cormorant", fontWeight: 600, fontSize: 28, lineHeight: 1.2, color: BRASS, letterSpacing: 1 },
  title: { fontFamily: "Cormorant", fontWeight: 500, fontSize: 22, lineHeight: 1.2, textAlign: "right" },
  meta: { color: MUTED, fontSize: 9.5, textAlign: "right" },
  row: { flexDirection: "row", gap: 16, marginTop: 18 },
  box: { flex: 1, padding: 12, borderWidth: 0.75, borderColor: RULE, borderRadius: 4 },
  label: { color: MUTED, fontSize: 9, marginBottom: 4 },
  strong: { fontWeight: 600 },
  th: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: INK, paddingBottom: 4, marginTop: 20, color: MUTED, fontSize: 9 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: RULE, paddingVertical: 7 },
  cWhat: { flex: 1, paddingRight: 10 },
  cQty: { width: 80, textAlign: "right" },
  cPrice: { width: 90, textAlign: "right" },
  cSum: { width: 90, textAlign: "right" },
  total: { flexDirection: "row", justifyContent: "flex-end", gap: 16, marginTop: 10 },
  totalAmount: { width: 120, textAlign: "right", fontSize: 13, fontWeight: 600 },
  note: { marginTop: 18, padding: 12, borderWidth: 0.75, borderColor: RULE, borderRadius: 4 },
  foot: { position: "absolute", top: 842 - 36, left: 44, right: 44, color: MUTED, fontSize: 8 },
});

export function PurchaseDoc({ d }: { d: PurchasePdfData }) {
  const a = d.atelier, sp = d.supplier;
  const priced = d.lines.some((l) => l.unit_cost_c != null);
  const t = purchaseTotal(d.lines);
  return (
    <Document title={`Bon de commande ${d.number}`} author={a.name} creator={a.name} producer={a.name} language="fr">
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <Text style={s.mark}>{a.name}</Text>
          <View>
            <Text style={s.title}>Bon de commande {d.number}</Text>
            <Text style={s.meta}>Le {day(d.issuedOn)}{d.expectedOn ? `   Livraison souhaitée le ${day(d.expectedOn)}` : ""}</Text>
          </View>
        </View>

        <View style={s.row}>
          <View style={s.box}>
            <Text style={s.label}>Fournisseur</Text>
            <Text style={s.strong}>{sp.name}</Text>
            {sp.phone && <Text>{sp.phone}</Text>}
            {sp.email && <Text>{sp.email}</Text>}
          </View>
          <View style={s.box}>
            <Text style={s.label}>Livrer à</Text>
            <Text style={s.strong}>{a.name}</Text>
            {a.street ? <Text>{a.street}</Text> : null}
            <Text>{a.city}</Text>
            {a.phones.map((p) => <Text key={p}>{p}</Text>)}
            {a.email ? <Text>{a.email}</Text> : null}
          </View>
        </View>

        <View>
          <View style={s.th} fixed>
            <Text style={s.cWhat}>Article</Text>
            <Text style={s.cQty}>Quantité</Text>
            {priced && <Text style={s.cPrice}>Prix unitaire</Text>}
            {priced && <Text style={s.cSum}>Montant</Text>}
          </View>
          {d.lines.map((l, n) => (
            <View key={n} style={s.tr} wrap={false}>
              <Text style={s.cWhat}>{l.name}</Text>
              <Text style={s.cQty}>{qty(l.qty, l.unit)}</Text>
              {priced && <Text style={s.cPrice}>{l.unit_cost_c != null ? mad(l.unit_cost_c) : "À confirmer"}</Text>}
              {priced && <Text style={s.cSum}>{l.unit_cost_c != null ? mad(Math.round(l.qty * l.unit_cost_c)) : ""}</Text>}
            </View>
          ))}
        </View>
        {priced && (
          <View style={s.total} wrap={false}>
            <Text>{t.unpriced ? "Total des lignes chiffrées" : "Total"}</Text>
            <Text style={s.totalAmount}>{mad(t.total_c)}</Text>
          </View>
        )}

        {d.note && (
          <View style={s.note} wrap={false}>
            <Text style={s.label}>Note</Text>
            <Text>{d.note}</Text>
          </View>
        )}

        <Text style={s.foot} fixed>{`${a.name}, ${a.city}   Bon de commande ${d.number}   Merci de confirmer le délai et le prix.`}</Text>
      </Page>
    </Document>
  );
}

/** the purchase order as a PDF file */
export async function purchasePdf(d: PurchasePdfData): Promise<Buffer> {
  fonts();
  return renderToBuffer(<PurchaseDoc d={d} />);
}

/** the file name a purchase order is saved under */
export const purchasePdfName = (number: string) => `Bon-de-commande-${number}.pdf`;
