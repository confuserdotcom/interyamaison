import { SITE_URL } from "@/lib/site";
import { firstName } from "@/lib/requests/templates";
import type { Stage } from "./stages";

/** the client's private page for a thread */
export const trackUrl = (token: string) => `${SITE_URL}/suivi/${token}`;

/** stages worth an e-mail to the client: the ones they wait for */
export const MAILED: Stage[] = ["confirmed", "in_production", "ready", "out_for_delivery", "delivered"];
export const isMailed = (s: string): s is Stage => (MAILED as string[]).includes(s);

const FR: Record<string, (n: string) => string> = {
  confirmed: (n) => `Votre commande ${n} est confirmée. Nous vous écrivons à chaque étape.`,
  in_production: (n) => `Votre commande ${n} est en fabrication à l'atelier.`,
  ready: (n) => `Votre commande ${n} est prête. Nous convenons avec vous de la livraison.`,
  out_for_delivery: (n) => `Votre commande ${n} est en route vers vous.`,
  delivered: (n) => `Votre commande ${n} est livrée. Merci pour votre confiance !`,
};
const EN: Record<string, (n: string) => string> = {
  confirmed: (n) => `Your order ${n} is confirmed. We will write at each step.`,
  in_production: (n) => `Your order ${n} is being made at the workshop.`,
  ready: (n) => `Your order ${n} is ready. We will agree the delivery with you.`,
  out_for_delivery: (n) => `Your order ${n} is on its way to you.`,
  delivered: (n) => `Your order ${n} has been delivered. Thank you for your trust!`,
};
export const SUBJECT_FR: Record<string, string> = {
  confirmed: "confirmée", in_production: "en fabrication", ready: "prête", out_for_delivery: "en route", delivered: "livrée",
};
export const SUBJECT_EN: Record<string, string> = {
  confirmed: "confirmed", in_production: "being made", ready: "ready", out_for_delivery: "on its way", delivered: "delivered",
};

/** the e-mail (or WhatsApp text) when an order reaches a stage, with the link to follow it */
export function stageMessage(p: { lang: string; client: string; atelier: string; number: string; stage: Stage; url: string }) {
  const en = p.lang === "en";
  const say = (en ? EN : FR)[p.stage] ?? (en ? EN : FR).confirmed;
  const name = firstName(p.client);
  const text = en
    ? `Hello ${name},\n\n${say(p.number)}\n\nFollow your order here, at any time:\n${p.url}\n\nThe ${p.atelier} workshop`
    : `Bonjour ${name},\n\n${say(p.number)}\n\nSuivez votre commande ici, à tout moment :\n${p.url}\n\nL'atelier ${p.atelier}`;
  const subject = en ? `Your order ${p.number}: ${SUBJECT_EN[p.stage] ?? "news"}` : `Votre commande ${p.number} : ${SUBJECT_FR[p.stage] ?? "du nouveau"}`;
  return { subject, text };
}

/** the link sent on WhatsApp from an order: where it stands, when that is a stage, else just the link */
export function linkMessage(p: { lang: string; client: string; atelier: string; number: string; status: string; url: string }): string {
  const stage = p.status === "done" ? "delivered" : p.status;
  if (isMailed(stage)) return stageMessage({ ...p, stage }).text;
  const name = firstName(p.client);
  return p.lang === "en"
    ? `Hello ${name}, this is the ${p.atelier} workshop. Follow your order ${p.number} here, at any time:\n${p.url}`
    : `Bonjour ${name}, ici l'atelier ${p.atelier}. Suivez votre commande ${p.number} ici, à tout moment :\n${p.url}`;
}

/** to the atelier, when a client accepts on their link */
export function acceptedNotice(p: { quote: string; order: string; client: string; adminUrl: string }) {
  return {
    subject: `Devis ${p.quote} accepté par le client`,
    text: `${p.client} vient d'accepter le devis ${p.quote} sur son lien de suivi.\n\nLa commande ${p.order} est créée :\n${p.adminUrl}`,
  };
}
