import "server-only";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatMAD } from "@/lib/money";
import { fonts } from "./register";

/** everything a delivery note shows; the caller reads it from the database */
export type DeliveryNoteData = {
  number: string; // the order's number
  issuedOn: string; // YYYY-MM-DD
  mode: "van" | "courier";
  plannedOn: string | null;
  slot: string | null; // already in words: "Matin"
  install: boolean;
  courier: string | null;
  tracking: string | null;
  /** cash to collect on delivery; 0 when there's nothing */
  collect_c: number;
  client: { name: string; phone: string | null; address: string | null; city: string | null };
  items: { label: string; qty: number }[];
  atelier: { name: string; city: string; phones: string[] };
  signed: { by: string | null; at: string; png: Buffer | null } | null;
};

const day = (d: string) => d.split("-").reverse().join("/");
// the PDF renderer draws formatMAD's narrow no-break space as a slash: a plain no-break space instead
const mad = (c: number) => formatMAD(c).replace(/ /g, " ");

const INK = "#2b2420", BRASS = "#7a5c33", RULE = "#d9d2c7", MUTED = "#6b625a";
const s = StyleSheet.create({
  page: { paddingTop: 44, paddingBottom: 48, paddingHorizontal: 44, fontFamily: "Manrope", fontSize: 10.5, color: INK, lineHeight: 1.4 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: BRASS },
  mark: { fontFamily: "Cormorant", fontWeight: 600, fontSize: 28, lineHeight: 1.2, color: BRASS, letterSpacing: 1 },
  title: { fontFamily: "Cormorant", fontWeight: 500, fontSize: 22, lineHeight: 1.2, textAlign: "right" },
  meta: { color: MUTED, fontSize: 9.5, textAlign: "right" },
  // the part a driver reads from a metre away
  to: { marginTop: 18, padding: 16, borderWidth: 1.5, borderColor: INK, borderRadius: 4 },
  label: { color: MUTED, fontSize: 9, marginBottom: 4 },
  toName: { fontSize: 20, fontWeight: 600, lineHeight: 1.25 },
  toPhone: { fontSize: 18, fontWeight: 600, marginTop: 4 },
  toLine: { fontSize: 13, marginTop: 4 },
  row: { flexDirection: "row", gap: 16, marginTop: 14 },
  box: { flex: 1, padding: 12, borderWidth: 0.75, borderColor: RULE, borderRadius: 4 },
  strong: { fontWeight: 600 },
  collect: { marginTop: 14, padding: 14, borderWidth: 1.5, borderColor: INK, borderRadius: 4, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  collectAmount: { fontSize: 20, fontWeight: 600 },
  th: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: INK, paddingBottom: 4, marginTop: 16, color: MUTED, fontSize: 9 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: RULE, paddingVertical: 7 },
  cWhat: { flex: 1, paddingRight: 10 },
  cQty: { width: 50, textAlign: "right" },
  sign: { marginTop: 22, flexDirection: "row", gap: 16 },
  signBox: { flex: 1, height: 96, padding: 10, borderWidth: 0.75, borderColor: RULE, borderRadius: 4 },
  signImg: { height: 60, objectFit: "contain", marginTop: 4 },
  foot: { position: "absolute", top: 842 - 36, left: 44, color: MUTED, fontSize: 8 },
});

export function DeliveryNote({ d }: { d: DeliveryNoteData }) {
  const a = d.atelier, c = d.client;
  const how = d.mode === "courier"
    ? `${d.courier ?? "Coursier"}${d.tracking ? `, suivi ${d.tracking}` : ""}`
    : `Livraison par l'atelier${d.slot ? `, ${d.slot.toLowerCase()}` : ""}${d.install ? ", avec la pose" : ""}`;
  return (
    <Document title={`Bon de livraison ${d.number}`} author={a.name} creator={a.name} producer={a.name} language="fr">
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <Text style={s.mark}>{a.name}</Text>
          <View>
            <Text style={s.title}>Bon de livraison {d.number}</Text>
            <Text style={s.meta}>Le {day(d.issuedOn)}{d.plannedOn && d.plannedOn !== d.issuedOn ? `   Livraison prévue le ${day(d.plannedOn)}` : ""}</Text>
          </View>
        </View>

        <View style={s.to}>
          <Text style={s.label}>Destinataire</Text>
          <Text style={s.toName}>{c.name}</Text>
          {c.phone && <Text style={s.toPhone}>{c.phone}</Text>}
          {c.address && <Text style={s.toLine}>{c.address}</Text>}
          {c.city && <Text style={[s.toLine, s.strong]}>{c.city}</Text>}
        </View>

        <View style={s.row}>
          <View style={s.box}>
            <Text style={s.label}>Expéditeur</Text>
            <Text style={s.strong}>{a.name}</Text>
            <Text>{a.city}</Text>
            {a.phones.map((p) => <Text key={p}>{p}</Text>)}
          </View>
          <View style={s.box}>
            <Text style={s.label}>Transport</Text>
            <Text>{how}</Text>
          </View>
        </View>

        <View style={s.collect} wrap={false}>
          <Text style={s.strong}>{d.collect_c > 0 ? "À encaisser à la livraison" : "Rien à encaisser"}</Text>
          <Text style={s.collectAmount}>{d.collect_c > 0 ? mad(d.collect_c) : "Payé"}</Text>
        </View>

        <View>
          <View style={s.th} fixed>
            <Text style={s.cWhat}>Contenu du colis</Text>
            <Text style={s.cQty}>Qté</Text>
          </View>
          {d.items.map((i, n) => (
            <View key={n} style={s.tr} wrap={false}>
              <Text style={s.cWhat}>{i.label}</Text>
              <Text style={s.cQty}>{i.qty}</Text>
            </View>
          ))}
        </View>

        <View style={s.sign} wrap={false}>
          <View style={s.signBox}>
            <Text style={s.label}>Reçu en bon état le</Text>
            {d.signed && <Text>{d.signed.at}</Text>}
          </View>
          <View style={s.signBox}>
            <Text style={s.label}>Nom et signature du client</Text>
            {d.signed?.by && <Text>{d.signed.by}</Text>}
            {/* eslint-disable-next-line jsx-a11y/alt-text -- a PDF image has no alt text */}
            {d.signed?.png && <Image style={s.signImg} src={{ data: d.signed.png, format: "png" }} />}
          </View>
        </View>

        <Text style={s.foot} fixed>{`${a.name}, ${a.city}   Commande ${d.number}`}</Text>
      </Page>
    </Document>
  );
}

/** the delivery note as a PDF file */
export async function deliveryNotePdf(d: DeliveryNoteData): Promise<Buffer> {
  fonts();
  return renderToBuffer(<DeliveryNote d={d} />);
}
