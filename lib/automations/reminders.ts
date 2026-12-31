import { dateFormat } from "@/lib/intl";
import { formatMAD } from "@/lib/money";
import { firstName } from "@/lib/requests/templates";
import type { Mail } from "./messages";

/** what reaches the client by itself; the three come from the database's client_reminders */
type To = { subject: string; client: string; email: string | null; phone: string | null; lang: string; token: string | null };
export type BalanceReminder = To & { nth: 1 | 2; order: string; number: string; owed_c: number; delivered_at: string };
export type DeliveryReminder = To & { order: string; number: string; on: string; slot: "morning" | "afternoon" | "evening" | null; city: string | null; install: boolean; owed_c: number };
export type VisitReminder = To & { request: string | null; number: string | null; kind: "measure" | "showroom"; starts_at: string; address: string | null; city: string | null };
export type ReminderKey = "balance_reminder" | "delivery_reminder" | "visit_reminder";
export const REMINDER_KEYS: ReminderKey[] = ["balance_reminder", "delivery_reminder", "visit_reminder"];

const TZ = "Africa/Casablanca";
const en = (lang: string) => lang === "en";
const loc = (lang: string) => (en(lang) ? "en-GB" : "fr-FR");
/** "mardi 3 décembre" / "Tuesday 3 December", for a plain date */
export const dayOf = (d: string, lang: string) =>
  dateFormat(loc(lang), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${d}T00:00:00Z`));
/** the same for an instant, in Oujda */
const dayAt = (iso: string, lang: string) => dateFormat(loc(lang), { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
export const timeAt = (iso: string) => dateFormat("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(":", "h");
const SLOT_FR = { morning: "dans la matinée", afternoon: "dans l'après-midi", evening: "en fin de journée" } as const;
const SLOT_EN = { morning: "in the morning", afternoon: "in the afternoon", evening: "in the evening" } as const;
const sign = (lang: string, atelier: string) => (en(lang) ? `The ${atelier} workshop` : `L'atelier ${atelier}`);
const hello = (lang: string, client: string) => (en(lang) ? `Hello ${firstName(client)}` : `Bonjour ${firstName(client)}`);

type P = { atelier: string; url: string | null };
/** where the atelier is, for a showroom visit */
type Place = { place: string | null };

// The balance: an amount and where to see it; never a threat, and the second one says so.
function balanceLines(r: BalanceReminder, p: P) {
  const amount = formatMAD(r.owed_c), day = dayAt(r.delivered_at, r.lang);
  if (en(r.lang)) {
    return [
      r.nth === 2 ? `A short reminder: ${amount} is still to be paid on your order ${r.number}, delivered on ${day}.` : `Your order ${r.number} was delivered on ${day}. ${amount} is still to be paid.`,
      p.url ? `Everything is on your page, with the ways to pay: ${p.url}` : `You can pay at the workshop, by transfer or in cash.`,
      `If you have already paid, thank you, and please ignore this message.`,
    ];
  }
  return [
    r.nth === 2 ? `Petit rappel : il reste ${amount} à régler sur votre commande ${r.number}, livrée le ${day}.` : `Votre commande ${r.number} a été livrée le ${day}. Il reste ${amount} à régler.`,
    p.url ? `Tout est sur votre page, avec les façons de payer : ${p.url}` : `Vous pouvez régler à l'atelier, par virement ou en espèces.`,
    `Si c'est déjà fait, merci, et ne tenez pas compte de ce message.`,
  ];
}

function deliveryLines(r: DeliveryReminder, p: P) {
  const day = dayOf(r.on, r.lang);
  if (en(r.lang)) {
    return [
      `We deliver your order ${r.number} tomorrow, ${day}${r.slot ? `, ${SLOT_EN[r.slot]}` : ""}${r.city ? `, in ${r.city}` : ""}.${r.install ? " We fit it on the spot." : ""}`,
      r.owed_c > 0 ? `${formatMAD(r.owed_c)} is left to pay on delivery.` : "",
      `Not available? Just reply to this message.`,
      p.url ? `Follow it here: ${p.url}` : "",
    ];
  }
  return [
    `Nous livrons votre commande ${r.number} demain, ${day}${r.slot ? `, ${SLOT_FR[r.slot]}` : ""}${r.city ? `, à ${r.city}` : ""}.${r.install ? " Nous la posons sur place." : ""}`,
    r.owed_c > 0 ? `Il restera ${formatMAD(r.owed_c)} à régler à la livraison.` : "",
    `Un empêchement ? Répondez simplement à ce message.`,
    p.url ? `Le suivi : ${p.url}` : "",
  ];
}

function visitLines(r: VisitReminder, p: P & Place) {
  const day = dayAt(r.starts_at, r.lang), time = timeAt(r.starts_at);
  const where = [r.address, r.city].filter(Boolean).join(", ");
  if (en(r.lang)) {
    return [
      r.kind === "measure"
        ? `We come tomorrow, ${day} at ${time}, to take the measurements${where ? ` (${where})` : ""}.`
        : `We expect you tomorrow, ${day} at ${time}, at the showroom${p.place ? ` (${p.place})` : ""}.`,
      `Not available? Just reply to this message and we will find another time.`,
      p.url ? `Your page: ${p.url}` : "",
    ];
  }
  return [
    r.kind === "measure"
      ? `Nous passons demain, ${day} à ${time}, pour prendre les mesures${where ? ` (${where})` : ""}.`
      : `Nous vous attendons demain, ${day} à ${time}, au showroom${p.place ? ` (${p.place})` : ""}.`,
    `Un empêchement ? Répondez simplement à ce message et nous trouverons un autre moment.`,
    p.url ? `Votre page : ${p.url}` : "",
  ];
}

const mailOf = (lang: string, client: string, atelier: string, subject: string, lines: string[]): Mail => ({
  subject,
  text: `${hello(lang, client)},\n\n${lines.filter(Boolean).join("\n\n")}\n\n${sign(lang, atelier)}`,
});
const waOf = (lang: string, client: string, atelier: string, lines: string[]) =>
  `${hello(lang, client)}, ${en(lang) ? `this is the ${atelier} workshop.` : `c'est l'atelier ${atelier}.`} ${lines.filter(Boolean).join(" ")}`;

export function balanceReminderMail(r: BalanceReminder, p: P): Mail {
  return mailOf(r.lang, r.client, p.atelier, en(r.lang) ? `Balance to pay: ${r.number}` : `Solde à régler : ${r.number}`, balanceLines(r, p));
}
export const balanceReminderWhatsApp = (r: BalanceReminder, p: P) => waOf(r.lang, r.client, p.atelier, balanceLines(r, p));

export function deliveryReminderMail(r: DeliveryReminder, p: P): Mail {
  return mailOf(r.lang, r.client, p.atelier, en(r.lang) ? `Your delivery tomorrow (${r.number})` : `Votre livraison demain (${r.number})`, deliveryLines(r, p));
}
export const deliveryReminderWhatsApp = (r: DeliveryReminder, p: P) => waOf(r.lang, r.client, p.atelier, deliveryLines(r, p));

export function visitReminderMail(r: VisitReminder, p: P & Place): Mail {
  const subject = r.kind === "measure"
    ? (en(r.lang) ? `Measurements tomorrow at ${timeAt(r.starts_at)}` : `Prise de mesures demain à ${timeAt(r.starts_at)}`)
    : (en(r.lang) ? `Your showroom visit tomorrow at ${timeAt(r.starts_at)}` : `Votre visite au showroom demain à ${timeAt(r.starts_at)}`);
  return mailOf(r.lang, r.client, p.atelier, subject, visitLines(r, p));
}
export const visitReminderWhatsApp = (r: VisitReminder, p: P & Place) => waOf(r.lang, r.client, p.atelier, visitLines(r, p));

/** any of the three, as the WhatsApp text the team sends by hand from the home page */
export function reminderWhatsApp(key: ReminderKey, r: BalanceReminder | DeliveryReminder | VisitReminder, p: P & Place): string {
  if (key === "balance_reminder") return balanceReminderWhatsApp(r as BalanceReminder, p);
  if (key === "delivery_reminder") return deliveryReminderWhatsApp(r as DeliveryReminder, p);
  return visitReminderWhatsApp(r as VisitReminder, p);
}
