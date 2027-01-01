import { dateFormat } from "@/lib/intl";
import { valueLabel } from "@/lib/dashboard/report";
import { formatMAD } from "@/lib/money";
import { ORDER_STATUS, type OrderStatus } from "@/lib/quotes/labels";
import { firstName } from "@/lib/requests/templates";
import { SOURCE } from "@/lib/requests/labels";
import type { Brief } from "@/lib/push/messages";

export type Unanswered = { subject: string; number: string; client: string; source: string; created_at: string };
export type FollowUp = { subject: string; number: string; client: string; email: string | null; lang: string; total_c: number; sent_at: string; valid_until: string | null; phone?: string | null };
export type Late = { number: string; client: string; due_on: string; status: string };
export type Owed = { subject: string; number: string; client: string; owed_c: number; held_c: number; delivered_at: string };
export type Weekly = {
  subject: string; from: string; to: string; requests: number; quotes: number; quoted_c: number; orders: number;
  ordered_c: number; received_c: number; unanswered: number; late: number; shapes: { key: string; n: number }[];
};
export type ReviewAsk = { subject: string; number: string; client: string; email: string | null; lang: string; quote: string; delivered_at: string; phone?: string | null };
export type Due = {
  now: string; today: string; unanswered: Unanswered[]; quote_followup: FollowUp[]; review_request: ReviewAsk[]; late_orders: Late[]; late_subject: string;
  balance_due: Owed[]; weekly_summary: Weekly | null; morning_brief?: Brief[];
};
export type Mail = { subject: string; text: string };

const TZ = "Africa/Casablanca";
const when = (iso: string) => dateFormat("fr-FR", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const date = (d: string) => dateFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(`${d}T00:00:00Z`));
const s = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const source = (k: string) => (SOURCE as Record<string, string>)[k] ?? k;
const status = (k: string) => ORDER_STATUS[k as OrderStatus] ?? k;

export function unansweredAlert(rows: Unanswered[], admin: string, hours: number): Mail {
  const lines = rows.map((r) => `- ${r.number}, ${r.client} (${source(r.source)}), reçue le ${when(r.created_at)}\n  ${admin}/admin/requests/${r.number}`);
  return {
    subject: rows.length === 1 ? `Demande ${rows[0].number} sans réponse depuis ${hours} h` : `${rows.length} demandes sans réponse depuis ${hours} h`,
    text: `${rows.length === 1 ? "Cette demande attend" : "Ces demandes attendent"} une réponse depuis plus de ${hours} h :\n\n${lines.join("\n")}\n\nToutes les demandes : ${admin}/admin/requests`,
  };
}

export function lateAlert(rows: Late[], admin: string): Mail {
  const lines = rows.map((r) => `- ${r.number}, ${r.client} : prévue le ${date(r.due_on)}, ${status(r.status).toLowerCase()}\n  ${admin}/admin/orders/${r.number}`);
  return {
    subject: rows.length === 1 ? `Commande ${rows[0].number} en retard` : `${rows.length} commandes en retard`,
    text: `${rows.length === 1 ? "Cette commande a dépassé sa date" : "Ces commandes ont dépassé leur date"} :\n\n${lines.join("\n")}\n\nL'atelier : ${admin}/admin/production`,
  };
}

export function balanceAlert(rows: Owed[], admin: string): Mail {
  const lines = rows.map((r) => `- ${r.number}, ${r.client} : reste ${formatMAD(r.owed_c)}${r.held_c ? ` (et ${formatMAD(r.held_c)} chez le livreur)` : ""}, livrée le ${when(r.delivered_at)}\n  ${admin}/admin/orders/${r.number}`);
  return {
    subject: rows.length === 1 ? `Solde à encaisser : ${rows[0].number}` : `${rows.length} soldes à encaisser`,
    text: `Livrée${rows.length === 1 ? "" : "s"}, pas encore payée${rows.length === 1 ? "" : "s"} en entier :\n\n${lines.join("\n")}`,
  };
}

export function weeklySummary(w: Weekly, admin: string): Mail {
  const shapes = w.shapes.length ? `\nLes formes les plus demandées : ${w.shapes.map((x) => `${valueLabel("shape", x.key).toLowerCase()} (${x.n})`).join(", ")}.` : "";
  const now = [w.unanswered && s(w.unanswered, "demande sans réponse", "demandes sans réponse"), w.late && s(w.late, "commande en retard", "commandes en retard")].filter(Boolean);
  return {
    subject: `La semaine du ${date(w.from)} au ${date(w.to)}`,
    text: [
      `La semaine du ${date(w.from)} au ${date(w.to)} :`,
      "",
      `- ${s(w.requests, "demande reçue", "demandes reçues")}`,
      `- ${s(w.quotes, "devis envoyé", "devis envoyés")}, ${formatMAD(w.quoted_c)}`,
      `- ${s(w.orders, "commande", "commandes")}, ${formatMAD(w.ordered_c)}`,
      `- ${formatMAD(w.received_c)} encaissés`,
      shapes,
      now.length ? `\nÀ voir aujourd'hui : ${now.join(", ")}.` : "",
      `\nLe tableau de bord : ${admin}/admin/dashboard?p=custom&from=${w.from}&to=${w.to}`,
    ].filter((x) => x !== "").join("\n"),
  };
}

/** to the client: a quote they have not answered, in their language, with their link */
export function followUpMessage(p: { lang: string; client: string; atelier: string; number: string; url: string }): Mail {
  const name = firstName(p.client);
  return p.lang === "en"
    ? {
        subject: `Your quote ${p.number}`,
        text: `Hello ${name},\n\nWe sent you the quote ${p.number} a few days ago. Do you have any questions, or would you like us to change something?\n\nYou can see it and accept it here:\n${p.url}\n\nOr simply reply to this e-mail.\n\nThe ${p.atelier} workshop`,
      }
    : {
        subject: `Votre devis ${p.number}`,
        text: `Bonjour ${name},\n\nNous vous avons envoyé le devis ${p.number} il y a quelques jours. Avez-vous des questions, ou souhaitez-vous que nous changions quelque chose ?\n\nVous pouvez le consulter et l'accepter ici :\n${p.url}\n\nOu répondez simplement à cet e-mail.\n\nL'atelier ${p.atelier}`,
      };
}

/** to the client, after delivery: a review on their link (e-mail, or the WhatsApp text) */
export function reviewMessage(p: { lang: string; client: string; atelier: string; number: string; url: string }): Mail {
  const name = firstName(p.client);
  return p.lang === "en"
    ? {
        subject: `How is your mirror? (${p.number})`,
        text: `Hello ${name},\n\nYour order ${p.number} was delivered a few days ago. We hope you like it.\n\nWould you tell us what you think? It takes a minute, on your page:\n${p.url}#avis\n\nIf anything is not right, simply reply to this e-mail and we will sort it out.\n\nThe ${p.atelier} workshop`,
      }
    : {
        subject: `Votre miroir vous plaît ? (${p.number})`,
        text: `Bonjour ${name},\n\nVotre commande ${p.number} a été livrée il y a quelques jours. Nous espérons qu'elle vous plaît.\n\nVoulez-vous nous dire ce que vous en pensez ? Cela prend une minute, sur votre page :\n${p.url}#avis\n\nSi quelque chose ne va pas, répondez simplement à cet e-mail et nous nous en occupons.\n\nL'atelier ${p.atelier}`,
      };
}

/** the same ask, short, for the staff to send on WhatsApp by hand */
export function reviewWhatsApp(p: { lang: string; client: string; atelier: string; number: string; url: string }): string {
  const name = firstName(p.client);
  return p.lang === "en"
    ? `Hello ${name}, this is the ${p.atelier} workshop. Your order ${p.number} was delivered: we hope you like it. Would you tell us what you think? It takes a minute: ${p.url}#avis`
    : `Bonjour ${name}, c'est l'atelier ${p.atelier}. Votre commande ${p.number} a été livrée : nous espérons qu'elle vous plaît. Voulez-vous nous dire ce que vous en pensez ? Cela prend une minute : ${p.url}#avis`;
}

/** the quote follow-up, short, for WhatsApp (sent free inside the client's window) */
export function followUpWhatsApp(p: { lang: string; client: string; atelier: string; number: string; url: string }): string {
  const name = firstName(p.client);
  return p.lang === "en"
    ? `Hello ${name}, this is the ${p.atelier} workshop. We sent you the quote ${p.number} a few days ago: any questions, or something to change? You can see it and accept it here: ${p.url}`
    : `Bonjour ${name}, c'est l'atelier ${p.atelier}. Nous vous avons envoyé le devis ${p.number} il y a quelques jours : des questions, ou quelque chose à changer ? Vous pouvez le consulter et l'accepter ici : ${p.url}`;
}
