import { formatDay } from "@/lib/admin/time";
import { formatMAD } from "@/lib/money";
import { firstName } from "@/lib/requests/templates";
import { type Line, lineTotal, totals } from "./lines";

export type QuoteForMessage = {
  number: string;
  lang: string;
  client: string;
  atelier: string;
  lines: Line[];
  depositPct: number;
  leadTime: string | null;
  validUntil: string | null;
  note: string | null;
  /** the client's private page, where they can also accept it */
  link?: string | null;
};

const WORDS = {
  fr: {
    hello: "Bonjour", intro: (n: string, a: string) => `Voici votre devis ${n} de l'atelier ${a} :`,
    discount: "remise", total: "Total", deposit: "Acompte à la commande", lead: "Délai", valid: "Valable jusqu'au",
    confirm: "Pour le confirmer, répondez simplement à ce message.",
    page: (u: string) => `Vous pouvez aussi le consulter et le confirmer sur votre page :\n${u}`, sign: (a: string) => `L'atelier ${a}`,
    subject: (n: string) => `Votre devis ${n}`,
  },
  en: {
    hello: "Hello", intro: (n: string, a: string) => `Here is your quote ${n} from the ${a} workshop:`,
    discount: "discount", total: "Total", deposit: "Deposit on order", lead: "Lead time", valid: "Valid until",
    confirm: "To confirm it, simply reply to this message.",
    page: (u: string) => `You can also read and confirm it on your page:\n${u}`, sign: (a: string) => `The ${a} workshop`,
    subject: (n: string) => `Your quote ${n}`,
  },
} as const;

const words = (lang: string) => WORDS[lang === "en" ? "en" : "fr"];

/**
 * The quote as a message the client reads on WhatsApp or in an e-mail: each
 * line with its price, the total, the deposit, the lead time and how long the
 * price holds. Plain text; the e-mail turns it into paragraphs.
 */
export function quoteMessage(q: QuoteForMessage): { subject: string; text: string } {
  const w = words(q.lang);
  const t = totals(q.lines, q.depositPct);
  const lines = q.lines.map((l) => {
    const head = `• ${l.label}${l.qty > 1 ? ` × ${l.qty}` : ""} : ${formatMAD(lineTotal(l))}`;
    const parts = [head];
    if (l.discount_c > 0) parts.push(`  (${w.discount} ${formatMAD(l.discount_c)})`);
    if (l.detail) parts.push(...l.detail.split("\n").map((d) => `  ${d}`));
    return parts.join("\n");
  });
  const facts = [
    `${w.total} : ${formatMAD(t.total)}`,
    q.depositPct > 0 ? `${w.deposit} : ${formatMAD(t.deposit)} (${q.depositPct} %)` : null,
    q.leadTime ? `${w.lead} : ${q.leadTime}` : null,
    q.validUntil ? `${w.valid} ${formatDay(q.validUntil)}` : null,
  ].filter(Boolean);
  const text = [
    `${w.hello} ${firstName(q.client)},`,
    w.intro(q.number, q.atelier),
    lines.join("\n"),
    facts.join("\n"),
    q.note?.trim() || null,
    w.confirm,
    q.link ? w.page(q.link) : null,
    w.sign(q.atelier),
  ].filter(Boolean).join("\n\n");
  return { subject: w.subject(q.number), text };
}

/** a friendly nudge about money still to pay: the deposit first, then the balance */
export function paymentReminder(p: { lang: string; client: string; atelier: string; number: string; left: number; depositLeft: number }): string {
  const name = firstName(p.client);
  if (p.lang === "en") {
    return p.depositLeft > 0
      ? `Hello ${name}, this is the ${p.atelier} workshop. To start making your order ${p.number}, the deposit is ${formatMAD(p.depositLeft)}. Thank you!`
      : `Hello ${name}, this is the ${p.atelier} workshop. For your order ${p.number}, ${formatMAD(p.left)} is left to pay. Thank you!`;
  }
  return p.depositLeft > 0
    ? `Bonjour ${name}, ici l'atelier ${p.atelier}. Pour lancer la fabrication de votre commande ${p.number}, l'acompte est de ${formatMAD(p.depositLeft)}. Merci !`
    : `Bonjour ${name}, ici l'atelier ${p.atelier}. Pour votre commande ${p.number}, il reste ${formatMAD(p.left)} à régler. Merci !`;
}

/** the card payment link, sent on WhatsApp: what it pays, how much, and the link */
export function payLinkMessage(p: { lang: string; client: string; atelier: string; number: string; amount: number; kind: string; url: string }): string {
  const name = firstName(p.client);
  if (p.lang === "en") {
    const what = p.kind === "deposit" ? "the deposit" : p.kind === "balance" ? "the balance" : "a payment";
    return `Hello ${name}, this is the ${p.atelier} workshop. Here is the link to pay ${what} for your order ${p.number} by card (${formatMAD(p.amount)}), on CMI's secure page:\n${p.url}`;
  }
  const what = p.kind === "deposit" ? "l'acompte" : p.kind === "balance" ? "le solde" : "un paiement";
  return `Bonjour ${name}, ici l'atelier ${p.atelier}. Voici le lien pour payer ${what} de votre commande ${p.number} par carte (${formatMAD(p.amount)}), sur la page sécurisée du CMI :\n${p.url}`;
}
