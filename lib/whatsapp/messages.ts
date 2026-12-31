import { dateFormat } from "@/lib/intl";
import { dayOf, timeAt } from "@/lib/automations/reminders";
import { formatMAD } from "@/lib/money";
import { firstName } from "@/lib/requests/templates";

/** what the site's button writes for the client, so the webhook finds the request */
export const siteMessage = (p: { lang: "fr" | "en"; number: string }) =>
  p.lang === "en" ? `Hello! My request ${p.number}` : `Bonjour ! Ma demande ${p.number}`;

/** the automatic answer to the client's first message about a request (free, inside the window) */
export function confirmText(p: { lang: string; client: string; atelier: string; number: string; url: string | null }): string {
  const name = firstName(p.client);
  if (p.lang === "en") {
    return `Hello ${name}, this is the ${p.atelier} workshop. We have your request ${p.number} and will answer you here soon.` +
      (p.url ? `\n\nYour private page, to follow it at any time:\n${p.url}` : "");
  }
  return `Bonjour ${name}, ici l'atelier ${p.atelier}. Nous avons bien votre demande ${p.number} et nous vous répondons ici très vite.` +
    (p.url ? `\n\nVotre page privée, pour la suivre à tout moment :\n${p.url}` : "");
}

/** to a number that named a request that is not theirs, or a new contact: no link, ever */
export const genericReply = (p: { lang: string; atelier: string }) =>
  p.lang === "en"
    ? `Hello, this is the ${p.atelier} workshop. Thank you for your message, we will answer you here soon.`
    : `Bonjour, ici l'atelier ${p.atelier}. Merci pour votre message, nous vous répondons ici très vite.`;

/** Templates to get approved in Meta (category "utility") before switching paid templates on. */
export const TEMPLATES = {
  order_update: (client: string, number: string, stage: string) => ({ name: "order_update", params: [firstName(client), number, stage] }),
  quote_followup: (client: string, number: string) => ({ name: "quote_followup", params: [firstName(client), number] }),
  review_request: (client: string, number: string) => ({ name: "review_request", params: [firstName(client), number] }),
  balance_reminder: (client: string, number: string, owed_c: number) => ({ name: "balance_reminder", params: [firstName(client), number, formatMAD(owed_c)] }),
  delivery_reminder: (client: string, number: string, on: string, lang: string) => ({ name: "delivery_reminder", params: [firstName(client), number, dayOf(on, lang)] }),
  visit_reminder: (client: string, startsAt: string, lang: string) => ({
    name: "visit_reminder",
    params: [firstName(client), dateFormat(lang === "en" ? "en-GB" : "fr-FR", { timeZone: "Africa/Casablanca", weekday: "long", day: "numeric", month: "long" }).format(new Date(startsAt)), timeAt(startsAt)],
  }),
};
