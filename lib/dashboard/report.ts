// What `dashboard(from, to)` returns, the words for it, and the same figures as CSV tables,
// so the page and the export never disagree.
import { PAY_METHOD } from "@/lib/quotes/labels";
import { dicts } from "@/lib/site";
import type { SiteStats } from "@/lib/integrations/posthog";
import { type Cell, dirhams } from "./csv";
import { bucketLabel, rate } from "./period";

export type Bucket = "day" | "week" | "month";
export type Dashboard = {
  from: string; to: string; today: string; demo: boolean; bucket: Bucket;
  money: { quoted_c: number; quotes: number; confirmed_c: number; orders: number; received_c: number; held_c: number; to_collect_c: number; by_method: { method: string; c: number }[] };
  funnel: { requests: number; configurator: number; replied: number; quoted: number; ordered: number; delivered: number };
  speed: { reply_h: number | null; reply_24h: number; replied: number; quote_d: number | null; delivery_d: number | null; late: { number: string; client: string; due_on: string; status: string }[] };
  sells: { items: { dim: Dim; key: string; sold: number; asked: number }[]; clients: { kind: string; orders: number; c: number }[]; cities: { city: string; orders: number; c: number }[] };
  sources: { source: string; requests: number; ordered: number }[];
  staff: { id: string; name: string; role: string; replies: number; requests: number; first: number; reply_h: number | null }[];
  stock: { low: { name: string; available: number; min: number; unit: string }[]; sales_c: number; cost_c: number; unpriced: number; costed: number; orders: number };
  series: { from: string; requests: number; orders: number; received_c: number }[];
};
export type Dim = "shape" | "frame" | "glass" | "led" | "size" | "option";

const fr = dicts.fr.config;
export const DIM: Record<Dim, string> = { shape: "Formes", size: "Tailles (plus grand côté)", frame: "Cadres", glass: "Verres", led: "Éclairage", option: "Options" };
const VALUE: Record<Dim, Record<string, string>> = {
  shape: { ...fr.shapes, custom: "Sur mesure (dessin)" },
  frame: { ...fr.frames, none: "Sans cadre" },
  glass: fr.glasses,
  led: { none: "Sans LED", back: "LED arrière", front: "LED avant" },
  size: { lt60: "Moins de 60 cm", "60-90": "60 à 90 cm", "90-120": "90 à 120 cm", "120-160": "120 à 160 cm", ge160: "160 cm et plus" },
  option: { bevel: "Biseau", antifog: "Anti-buée", led: "Éclairage LED" },
};
export const valueLabel = (dim: Dim, key: string) => VALUE[dim]?.[key] ?? key;

export const SOURCE_LABEL: Record<string, string> = { configurator: "Configurateur", contact: "Formulaire de contact", pro: "Formulaire pro" };
export const CLIENT_LABEL: Record<string, string> = { private: "Particuliers", pro: "Professionnels" };
export const CITY_LABEL: Record<string, string> = { oujda: "Oujda", other: "Autres villes", unknown: "Ville inconnue" };
export const methodLabel = (m: string) => (PAY_METHOD as Record<string, string>)[m] ?? m;

/** hours as people say them: `45 min`, `3,5 h`, `2 j 4 h` */
export function hours(h: number | null): string {
  if (h == null) return "–";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${String(Math.round(h * 10) / 10).replace(".", ",")} h`;
  const d = Math.floor(h / 24);
  const r = Math.round(h - d * 24);
  return r ? `${d} j ${r} h` : `${d} j`;
}
export const days = (d: number | null) => (d == null ? "–" : `${String(d).replace(".", ",")} j`);

/** the funnel as steps, each with its rate from the step before */
export function funnelSteps(f: Dashboard["funnel"]) {
  const steps = [
    { key: "requests", label: "Demandes reçues", n: f.requests },
    { key: "replied", label: "Répondues", n: f.replied },
    { key: "quoted", label: "Devis envoyé", n: f.quoted },
    { key: "ordered", label: "Commandées", n: f.ordered },
    { key: "delivered", label: "Livrées", n: f.delivered },
  ];
  return steps.map((s, i) => ({ ...s, rate: i ? rate(s.n, steps[i - 1].n) : null }));
}

export const VISIT_SOURCE: Record<string, string> = { google: "Google", instagram: "Instagram", facebook: "Facebook", whatsapp: "Lien WhatsApp", direct: "Accès direct", other: "Autres sites" };

/** the site's own steps, before a request: visits, configurator, a design taken to the end */
export function siteSteps(s: SiteStats) {
  const steps = [
    { key: "visits", label: "Visites du site", n: s.visits },
    { key: "configurator", label: "Configurateur ouvert", n: s.configurator },
    { key: "designing", label: "Miroir composé", n: s.designing },
    { key: "finished", label: "Dessin terminé (image ou devis)", n: s.finished },
    { key: "sent", label: "Demande envoyée du site", n: s.requests },
  ];
  return steps.map((x, i) => ({ ...x, rate: i ? rate(x.n, steps[i - 1].n) : null }));
}

/** margin over the orders taken: sales less material cost, null without any costed order */
export function margin(s: Dashboard["stock"]) {
  if (!s.costed) return null;
  return { c: s.sales_c - s.cost_c, pct: s.sales_c ? Math.round(((s.sales_c - s.cost_c) / s.sales_c) * 100) : null };
}

/** every table of the page, for the CSV export (one part, or all of them) */
export function csvParts(d: Dashboard, site?: SiteStats | null): Record<string, { title: string; head: string[]; rows: Cell[][] }> {
  const m = d.money;
  const mg = margin(d.stock);
  return {
    ...(site ? { site: {
      title: "Site (PostHog)",
      head: ["Ligne", "Nombre", "Taux depuis l'étape d'avant (%)"],
      rows: [
        ...siteSteps(site).map((x): Cell[] => [x.label, x.n, x.rate]),
        ["Pages vues", site.pageviews, null],
        ...site.sources.map((x): Cell[] => [`Visites : ${VISIT_SOURCE[x.source] ?? x.source}`, x.visits, null]),
        ...site.pages.map((x): Cell[] => [`Page ${x.page}`, x.views, null]),
      ],
    } } : {}),
    money: {
      title: `Argent du ${d.from} au ${d.to} (MAD)`,
      head: ["Ligne", "Montant MAD", "Nombre"],
      rows: [
        ["Devis envoyés", dirhams(m.quoted_c), m.quotes],
        ["Commandes confirmées", dirhams(m.confirmed_c), m.orders],
        ["Encaissé", dirhams(m.received_c), null],
        ...m.by_method.map((x): Cell[] => [`Encaissé : ${methodLabel(x.method)}`, dirhams(x.c), null]),
        ["Chez les transporteurs (aujourd'hui)", dirhams(m.held_c), null],
        ["Reste à encaisser (aujourd'hui)", dirhams(m.to_collect_c), null],
      ],
    },
    series: {
      title: "Dans le temps",
      head: ["Période", "Début", "Demandes", "Commandes", "Encaissé MAD"],
      rows: d.series.map((x) => [bucketLabel(x.from, d.bucket), x.from, x.requests, x.orders, dirhams(x.received_c)]),
    },
    funnel: {
      title: "Parcours des demandes de la période",
      head: ["Étape", "Nombre", "Taux depuis l'étape d'avant (%)"],
      rows: funnelSteps(d.funnel).map((s) => [s.label, s.n, s.rate]),
    },
    speed: {
      title: "Délais",
      head: ["Mesure", "Valeur"],
      rows: [
        ["Première réponse, en heures (moyenne)", d.speed.reply_h],
        ["Réponses en moins de 24 h", `${d.speed.reply_24h} sur ${d.speed.replied}`],
        ["Demande à devis, en jours (moyenne)", d.speed.quote_d],
        ["Commande à livraison, en jours (moyenne)", d.speed.delivery_d],
        ["Commandes en retard (aujourd'hui)", d.speed.late.length],
        ...d.speed.late.map((l): Cell[] => [`En retard : ${l.number}, ${l.client}`, l.due_on]),
      ],
    },
    sells: {
      title: "Ce qui se vend (miroirs commandés et demandés)",
      head: ["Catégorie", "Valeur", "Commandés", "Demandés"],
      rows: [
        ...d.sells.items.map((x): Cell[] => [DIM[x.dim] ?? x.dim, valueLabel(x.dim, x.key), x.sold, x.asked]),
        ...d.sells.clients.map((x): Cell[] => ["Clients", CLIENT_LABEL[x.kind] ?? x.kind, x.orders, null]),
        ...d.sells.cities.map((x): Cell[] => ["Villes", CITY_LABEL[x.city] ?? x.city, x.orders, null]),
      ],
    },
    sources: {
      title: "D'où viennent les demandes",
      head: ["Source", "Demandes", "Devenues commandes", "Taux (%)"],
      rows: d.sources.map((x) => [SOURCE_LABEL[x.source] ?? x.source, x.requests, x.ordered, rate(x.ordered, x.requests)]),
    },
    staff: {
      title: "Équipe",
      head: ["Personne", "Réponses", "Demandes suivies", "Premières réponses", "Première réponse, en heures (moyenne)"],
      rows: d.staff.map((x) => [x.name, x.replies, x.requests, x.first, x.reply_h]),
    },
    stock: {
      title: "Stock et marge",
      head: ["Ligne", "Valeur"],
      rows: [
        ["Ventes des commandes de la période (MAD)", dirhams(d.stock.sales_c)],
        ["Coût matière (MAD)", dirhams(d.stock.cost_c)],
        ["Marge (MAD)", mg ? dirhams(mg.c) : null],
        ["Marge (%)", mg?.pct ?? null],
        ["Matières sans prix", d.stock.unpriced],
        ...d.stock.low.map((l): Cell[] => [`Sous le minimum : ${l.name}`, `${l.available} / ${l.min} ${l.unit}`]),
      ],
    },
  };
}

export const PARTS = ["site", "money", "series", "funnel", "speed", "sells", "sources", "staff", "stock"] as const;
export type Part = (typeof PARTS)[number];
export const isPart = (s: unknown): s is Part => typeof s === "string" && (PARTS as readonly string[]).includes(s);
