import { dateFormat } from "@/lib/intl";
import { TZ } from "@/lib/admin/time";
import { firstName } from "@/lib/requests/templates";
import type { Kind } from "./plan";

/** "mardi 24 novembre à 10 h 30" / "Tuesday 24 November at 10:30", in Oujda's time */
export function whenText(iso: string, lang: string): string {
  const en = lang === "en";
  const d = dateFormat(en ? "en-GB" : "fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
  const t = dateFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  return en ? `${d} at ${t}` : `${d} à ${t.replace(":", " h ")}`;
}

/**
 * The message that confirms a visit to the client, for WhatsApp and e-mail.
 * A measure visit says where we come; a showroom appointment says where we are.
 */
export function visitMessage(p: {
  lang: string; client: string; atelier: string; kind: Kind; at: string; moved?: boolean;
  address: string | null; showroom: string | null; phone: string | null;
}) {
  const en = p.lang === "en";
  const name = firstName(p.client);
  const when = whenText(p.at, p.lang);
  const call = p.phone ? (en ? `\n\nTo change the time, call or write to us on ${p.phone}.` : `\n\nPour changer l'heure, appelez-nous ou écrivez-nous au ${p.phone}.`) : "";
  const body = p.kind === "measure"
    ? en
      ? `${p.moved ? "Your measuring visit has a new time" : "We will come to take the measurements"}: ${when}${p.address ? `, at ${p.address}` : ""}.`
      : `${p.moved ? "Notre visite pour prendre les mesures change d'heure" : "Nous passons prendre les mesures"} : ${when}${p.address ? `, ${p.address}` : ""}.`
    : en
      ? `${p.moved ? "Your appointment has a new time" : "Your appointment at our showroom is booked"}: ${when}${p.showroom ? `, ${p.showroom}` : ""}.`
      : `${p.moved ? "Votre rendez-vous change d'heure" : "Votre rendez-vous au showroom est noté"} : ${when}${p.showroom ? `, ${p.showroom}` : ""}.`;
  const text = en
    ? `Hello ${name},\n\n${body}${call}\n\nThe ${p.atelier} workshop`
    : `Bonjour ${name},\n\n${body}${call}\n\nL'atelier ${p.atelier}`;
  const subject = p.kind === "measure"
    ? en ? `Measuring visit: ${when}` : `Prise de mesures : ${when}`
    : en ? `Showroom appointment: ${when}` : `Rendez-vous au showroom : ${when}`;
  return { subject, text };
}
