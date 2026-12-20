// What `dashboard(from, to)` returns, the words for it, and the same figures as CSV tables,
// so the page and the export never disagree.
import { type T, fr, frT } from "@/lib/admin/i18n/core";
import { PAY_METHOD } from "@/lib/quotes/labels";
import { dicts } from "@/lib/site";
import type { SiteStats } from "@/lib/integrations/posthog";
import { type Cell, dirhams } from "./csv";
import { bucketLabel, rate } from "./period";

export type Bucket = "day" | "week" | "month";
export type Dashboard = {
  from: string; to: string; today: string; demo: boolean; bucket: Bucket;
  money: { quoted_c: number; quotes: number; confirmed_c: number; orders: number; received_c: number; held_c: number; to_collect_c: number;
    /** as it stood at the end of the period; absent until the database has CON-240 */
    to_collect_end_c?: number; by_method: { method: string; c: number }[] };
  funnel: { requests: number; configurator: number; replied: number; quoted: number; ordered: number; delivered: number };
  speed: { reply_h: number | null;
    /** the median first reply; absent until the database has CON-240 */
    reply_med_h?: number | null;
    /** how many were late at the end of the period; absent until the database has CON-240 */
    late_end?: number; reply_24h: number; replied: number; quote_d: number | null; delivery_d: number | null; late: { number: string; client: string; due_on: string; status: string }[] };
  sells: { items: { dim: Dim; key: string; sold: number; asked: number }[]; clients: { kind: string; orders: number; c: number }[]; cities: { city: string; orders: number; c: number }[] };
  sources: { source: string; requests: number; ordered: number }[];
  staff: { id: string; name: string; role: string; replies: number; requests: number; first: number; reply_h: number | null }[];
  stock: { low: { name: string; available: number; min: number; unit: string }[]; sales_c: number; cost_c: number; unpriced: number; costed: number; orders: number };
  series: { from: string; requests: number; orders: number; received_c: number }[];
};
export type Dim = "shape" | "frame" | "glass" | "led" | "size" | "option";

export const DIM: Record<Dim, string> = { shape: fr("Formes"), size: fr("Tailles (plus grand côté)"), frame: fr("Cadres"), glass: fr("Verres"), led: fr("Éclairage"), option: fr("Options") };
/** the dashboard's own names; shapes, frames and glasses come from the site's words */
const OWN: Partial<Record<Dim, Record<string, string>>> = {
  shape: { custom: fr("Sur mesure (dessin)") },
  frame: { none: fr("Sans cadre") },
  led: { none: fr("Sans LED"), back: fr("LED arrière"), front: fr("LED avant") },
  size: { lt60: fr("Moins de 60 cm"), "60-90": fr("60 à 90 cm"), "90-120": fr("90 à 120 cm"), "120-160": fr("120 à 160 cm"), ge160: fr("160 cm et plus") },
  option: { bevel: fr("Biseau"), antifog: fr("Anti-buée"), led: fr("Éclairage LED") },
};
export function valueLabel(dim: Dim, key: string, t: T = frT): string {
  const own = OWN[dim]?.[key];
  if (own) return t(own);
  const c = dicts[t.lang].config;
  const site: Partial<Record<Dim, Record<string, string>>> = { shape: c.shapes, frame: c.frames, glass: c.glasses };
  return site[dim]?.[key] ?? key;
}

export const SOURCE_LABEL: Record<string, string> = { configurator: fr("Configurateur"), contact: fr("Formulaire de contact"), pro: fr("Formulaire pro"), whatsapp: fr("WhatsApp"), phone: fr("Téléphone"), showroom: fr("Showroom"), other: fr("Autre"), more: fr("Autres canaux") };

type SourceRow = Dashboard["sources"][number];
/**
 * The sources as the panel shows them: the biggest first, and past `keep` rows the smallest folded
 * into one "Autres canaux", so the tab still fits one screen with every way a request comes in
 * (seven since CON-313). The CSV keeps them all.
 */
export function foldSources(rows: readonly SourceRow[], keep = 5): SourceRow[] {
  if (rows.length <= keep) return [...rows];
  const sorted = [...rows].sort((a, b) => b.requests - a.requests || a.source.localeCompare(b.source));
  const rest = sorted.slice(keep - 1);
  return [...sorted.slice(0, keep - 1), { source: "more", requests: rest.reduce((n, x) => n + x.requests, 0), ordered: rest.reduce((n, x) => n + x.ordered, 0) }];
}
export const CLIENT_LABEL: Record<string, string> = { private: fr("Particuliers"), pro: fr("Professionnels") };
export const CITY_LABEL: Record<string, string> = { oujda: "Oujda", other: fr("Autres villes"), unknown: fr("Ville inconnue") };
/** a label from one of the maps above, in the reader's language; an unknown key shows as is */
export const label = (map: Record<string, string>, key: string, t: T = frT) => (map[key] ? t(map[key]) : key);
/** "more" is the row foldMethods makes of the smallest methods */
const METHOD_LABEL: Record<string, string> = { ...PAY_METHOD, more: fr("Autres moyens") };
export const methodLabel = (m: string, t: T = frT) => label(METHOD_LABEL, m, t);

type MethodRow = Dashboard["money"]["by_method"][number];
/**
 * The payment methods as "Paiements et devis" shows them: the biggest first, and past `keep` rows
 * the smallest folded into one "Autres moyens", so the sales tab fits one screen with all six
 * methods in use (CON-322), as foldSources does for the sources. The CSV keeps them all.
 */
export function foldMethods(rows: readonly MethodRow[], keep = 4): MethodRow[] {
  if (rows.length <= keep) return [...rows];
  const sorted = [...rows].sort((a, b) => b.c - a.c || a.method.localeCompare(b.method));
  const rest = sorted.slice(keep - 1);
  return [...sorted.slice(0, keep - 1), { method: "more", c: rest.reduce((n, x) => n + x.c, 0) }];
}

/** hours as people say them: `45 min`, `3,5 h`, `2 j 4 h` */
export function hours(h: number | null, t: T = frT): string {
  if (h == null) return "–";
  const dec = (x: number) => (t.lang === "fr" ? String(x).replace(".", ",") : String(x));
  const day = t.lang === "fr" ? "j" : "d";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${dec(Math.round(h * 10) / 10)} h`;
  const d = Math.floor(h / 24);
  const r = Math.round(h - d * 24);
  return r ? `${d} ${day} ${r} h` : `${d} ${day}`;
}
export const days = (d: number | null, t: T = frT) => (d == null ? "–" : t.lang === "fr" ? `${String(d).replace(".", ",")} j` : `${d} d`);

/** the funnel as steps, each with its rate from the step before */
export function funnelSteps(f: Dashboard["funnel"], t: T = frT) {
  const steps = [
    { key: "requests", label: t("Demandes reçues"), n: f.requests },
    { key: "replied", label: t("Répondues"), n: f.replied },
    { key: "quoted", label: t("Devis envoyé"), n: f.quoted },
    { key: "ordered", label: t("Commandées"), n: f.ordered },
    { key: "delivered", label: t("Livrées"), n: f.delivered },
  ];
  return steps.map((s, i) => ({ ...s, rate: i ? rate(s.n, steps[i - 1].n) : null }));
}

export const VISIT_SOURCE: Record<string, string> = { google: "Google", instagram: "Instagram", facebook: "Facebook", whatsapp: fr("Lien WhatsApp"), direct: fr("Accès direct"), other: fr("Autres sites") };

/** the site's own steps, before a request: visits, configurator, a design taken to the end */
export function siteSteps(s: SiteStats, t: T = frT) {
  const steps = [
    { key: "visits", label: t("Visites du site"), n: s.visits },
    { key: "configurator", label: t("Configurateur ouvert"), n: s.configurator },
    { key: "designing", label: t("Miroir composé"), n: s.designing },
    { key: "finished", label: t("Dessin terminé (image ou devis)"), n: s.finished },
    { key: "sent", label: t("Demande envoyée du site"), n: s.requests },
  ];
  return steps.map((x, i) => ({ ...x, rate: i ? rate(x.n, steps[i - 1].n) : null }));
}

/** margin over the orders taken: sales less material cost, null without any costed order */
export function margin(s: Dashboard["stock"]) {
  if (!s.costed) return null;
  return { c: s.sales_c - s.cost_c, pct: s.sales_c ? Math.round(((s.sales_c - s.cost_c) / s.sales_c) * 100) : null };
}

/** every table of the page, for the CSV export (one part, or all of them) */
export function csvParts(d: Dashboard, site?: SiteStats | null, t: T = frT): Record<string, { title: string; head: string[]; rows: Cell[][] }> {
  const m = d.money;
  const mg = margin(d.stock);
  return {
    ...(site ? { site: {
      title: t("Site (PostHog)"),
      head: [t("Ligne"), t("Nombre"), t("Taux depuis l'étape d'avant (%)")],
      rows: [
        ...siteSteps(site, t).map((x): Cell[] => [x.label, x.n, x.rate]),
        [t("Pages vues"), site.pageviews, null],
        ...site.sources.map((x): Cell[] => [t("Visites : {source}", { source: label(VISIT_SOURCE, x.source, t) }), x.visits, null]),
        ...site.pages.map((x): Cell[] => [t("Page {page}", { page: x.page }), x.views, null]),
      ],
    } } : {}),
    money: {
      title: t("Argent du {from} au {to} (MAD)", { from: d.from, to: d.to }),
      head: [t("Ligne"), t("Montant MAD"), t("Nombre")],
      rows: [
        [t("Devis envoyés"), dirhams(m.quoted_c), m.quotes],
        [t("Commandes confirmées"), dirhams(m.confirmed_c), m.orders],
        [t("Encaissé"), dirhams(m.received_c), null],
        ...m.by_method.map((x): Cell[] => [t("Encaissé : {method}", { method: methodLabel(x.method, t) }), dirhams(x.c), null]),
        [t("Chez les transporteurs (aujourd'hui)"), dirhams(m.held_c), null],
        [t("Reste à encaisser (aujourd'hui)"), dirhams(m.to_collect_c), null],
      ],
    },
    series: {
      title: t("Dans le temps"),
      head: [t("Période"), t("Début"), t("Demandes"), t("Commandes"), t("Encaissé MAD")],
      rows: d.series.map((x) => [bucketLabel(x.from, d.bucket, t.lang), x.from, x.requests, x.orders, dirhams(x.received_c)]),
    },
    funnel: {
      title: t("Parcours des demandes de la période"),
      head: [t("Étape"), t("Nombre"), t("Taux depuis l'étape d'avant (%)")],
      rows: funnelSteps(d.funnel, t).map((s) => [s.label, s.n, s.rate]),
    },
    speed: {
      title: t("Délais"),
      head: [t("Mesure"), t("Valeur")],
      rows: [
        [t("Première réponse, en heures (moyenne)"), d.speed.reply_h],
        [t("Réponses en moins de 24 h"), t("{n} sur {of}", { n: d.speed.reply_24h, of: d.speed.replied })],
        [t("Demande à devis, en jours (moyenne)"), d.speed.quote_d],
        [t("Commande à livraison, en jours (moyenne)"), d.speed.delivery_d],
        [t("Commandes en retard (aujourd'hui)"), d.speed.late.length],
        ...d.speed.late.map((l): Cell[] => [t("En retard : {number}, {client}", { number: l.number, client: l.client }), l.due_on]),
      ],
    },
    sells: {
      title: t("Ce qui se vend (miroirs commandés et demandés)"),
      head: [t("Catégorie"), t("Valeur"), t("Commandés"), t("Demandés")],
      rows: [
        ...d.sells.items.map((x): Cell[] => [label(DIM, x.dim, t), valueLabel(x.dim, x.key, t), x.sold, x.asked]),
        ...d.sells.clients.map((x): Cell[] => [t("Clients"), label(CLIENT_LABEL, x.kind, t), x.orders, null]),
        ...d.sells.cities.map((x): Cell[] => [t("Villes"), label(CITY_LABEL, x.city, t), x.orders, null]),
      ],
    },
    sources: {
      title: t("D'où viennent les demandes"),
      head: [t("Source"), t("Demandes"), t("Devenues commandes"), t("Taux (%)")],
      rows: d.sources.map((x) => [label(SOURCE_LABEL, x.source, t), x.requests, x.ordered, rate(x.ordered, x.requests)]),
    },
    staff: {
      title: t("Équipe"),
      head: [t("Personne"), t("Réponses"), t("Demandes suivies"), t("Premières réponses"), t("Première réponse, en heures (moyenne)")],
      rows: d.staff.map((x) => [x.name, x.replies, x.requests, x.first, x.reply_h]),
    },
    stock: {
      title: t("Stock et marge"),
      head: [t("Ligne"), t("Valeur")],
      rows: [
        [t("Ventes des commandes de la période (MAD)"), dirhams(d.stock.sales_c)],
        [t("Coût matière (MAD)"), dirhams(d.stock.cost_c)],
        [t("Marge (MAD)"), mg ? dirhams(mg.c) : null],
        [t("Marge (%)"), mg?.pct ?? null],
        [t("Matières sans prix"), d.stock.unpriced],
        ...d.stock.low.map((l): Cell[] => [t("Sous le minimum : {name}", { name: l.name }), `${l.available} / ${l.min} ${l.unit}`]),
      ],
    },
  };
}

export const PARTS = ["site", "money", "series", "funnel", "speed", "sells", "sources", "staff", "stock"] as const;
export type Part = (typeof PARTS)[number];
