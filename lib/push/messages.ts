import { numberFormat } from "@/lib/intl";
import type { PushPayload } from "@/lib/integrations/push";

export type Brief = { subject: string; user: string; role: "manager" | "staff"; visits: number; deliveries: number; unanswered: number; late: number; owed_c: number | null; reviews: number | null };

const first = (name: string) => name.trim().split(/\s+/)[0] ?? "";
const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
const dh = (c: number) => `${numberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(c / 100)).replace(/ | /g, " ")} DH`;

export const newRequestPush = (r: { number: string; name: string; city: string | null }): PushPayload =>
  ({ title: `Nouvelle demande ${r.number}`, body: [first(r.name), r.city].filter(Boolean).join(", "), url: `/admin/requests/${r.number}`, tag: r.number });
export const whatsappPush = (r: { number: string; client: string }): PushPayload =>
  ({ title: `WhatsApp · ${first(r.client)}`, body: `Nouveau message sur la demande ${r.number}`, url: `/admin/requests/${r.number}`, tag: `wa-${r.number}` });
export const reviewPush = (r: { order: string; stars: number }): PushPayload =>
  ({ title: `Nouvel avis ${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)}`, body: `Commande ${r.order}`, url: "/admin/reviews", tag: `avis-${r.order}` });
export const unansweredPush = (k: number, hours: number): PushPayload =>
  ({ title: "Demandes sans réponse", body: `${n(k, "demande attend", "demandes attendent")} une réponse depuis plus de ${hours} h`, url: "/admin/requests", tag: "unanswered" });
export const latePush = (k: number): PushPayload =>
  ({ title: "Commandes en retard", body: `${n(k, "commande a", "commandes ont")} dépassé leur date`, url: "/admin/production", tag: "late" });
export const balancePush = (k: number): PushPayload =>
  ({ title: "Solde à encaisser", body: `${n(k, "commande livrée n'est", "commandes livrées ne sont")} pas payée${k === 1 ? "" : "s"} en entier`, url: "/admin/orders", tag: "balance" });
export const weeklyPush = (): PushPayload =>
  ({ title: "Résumé de la semaine", body: "Les chiffres de la semaine passée sont prêts", url: "/admin/dashboard", tag: "weekly" });

/** the morning brief: only the counts that are not zero; null when nothing waits */
export function briefPush(b: Brief): PushPayload | null {
  const parts = [
    b.visits && n(b.visits, "visite", "visites"),
    b.deliveries && n(b.deliveries, "livraison", "livraisons"),
    b.unanswered && n(b.unanswered, "demande sans réponse", "demandes sans réponse"),
    b.late && n(b.late, "commande en retard", "commandes en retard"),
    b.owed_c && `${dh(b.owed_c)} à encaisser`,
    b.reviews && n(b.reviews, "avis à lire", "avis à lire"),
  ].filter(Boolean) as string[];
  return parts.length ? { title: "Aujourd'hui", body: parts.join(", "), url: "/admin", tag: "brief" } : null;
}
