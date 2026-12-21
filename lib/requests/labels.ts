import { type T, fr, frT } from "@/lib/admin/i18n/core";
/** French words for what the database stores, and small helpers for the inbox */
export const STATUS = {
  new: "Nouvelle",
  waiting: "Attend le client",
  quoted: "Devis envoyé",
  won: "Commandée",
  lost: "Perdue",
  spam: "Indésirable",
} as const;
export type Status = keyof typeof STATUS;
export const STATUSES = Object.keys(STATUS) as Status[];

/** where a request came from: the website's three forms, WhatsApp, or the team writing it down (CON-313) */
export const SOURCE = { configurator: "Configurateur", contact: "Contact", pro: "Pro", whatsapp: "WhatsApp", phone: "Téléphone", showroom: "Showroom", other: "Autre" } as const;
export type Source = keyof typeof SOURCE;

export const OUTCOME = {
  no_answer: "Pas de réponse",
  call_back: "À rappeler",
  quote_given: "Prix donné",
  other: "Autre",
} as const;
export type Outcome = keyof typeof OUTCOME;

/** the inbox's tabs; "todo" is what still needs the team */
export const TABS = {
  todo: { label: "À traiter", statuses: ["new", "waiting"] },
  new: { label: "Nouvelles", statuses: ["new"] },
  waiting: { label: "Attendent le client", statuses: ["waiting"] },
  quoted: { label: "Devis envoyé", statuses: ["quoted"] },
  won: { label: "Commandées", statuses: ["won"] },
  lost: { label: "Perdues", statuses: ["lost"] },
  spam: { label: "Indésirables", statuses: ["spam"] },
} as const satisfies Record<string, { label: string; statuses: readonly Status[] }>;
export type Tab = keyof typeof TABS;
export const isTab = (x: unknown): x is Tab => typeof x === "string" && Object.hasOwn(TABS, x);

/** how long something has waited, the way people say it: "3 min", "5 h", "2 j" */
export function waited(from: Date | string, now: Date = new Date(), t: T = frT): string {
  const min = Math.max(0, Math.floor((now.getTime() - new Date(from).getTime()) / 60_000));
  if (min < 1) return t("à l'instant");
  if (min < 60) return t("{n} min", { n: min });
  const h = Math.floor(min / 60);
  if (h < 24) return t("{n} h", { n: h });
  return t("{n} j", { n: Math.floor(h / 24) });
}

/** the same, inside a sentence ("depuis 5 h", "depuis moins d'une minute") */
export const waitedFor = (from: Date | string, now: Date = new Date(), t: T = frT) => {
  const w = waited(from, now, t);
  return w === t("à l'instant") ? t("moins d'une minute") : w;
};

/** unanswered for a day or more: the inbox and Today show it in red */
export const isLate = (from: Date | string, now: Date = new Date()) => now.getTime() - new Date(from).getTime() >= 24 * 3_600_000;

/**
 * The inbox search box as a PostgREST `or` filter over request_list: the
 * number, the client's name, e-mail or phone. Characters that would change the
 * filter's meaning are dropped; a number typed as 06… also finds +2126….
 */
export function searchFilter(q: string): string | null {
  const s = q.replace(/[,()*%\\:"]/g, " ").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!s) return null;
  const parts = [`number.ilike.*${s}*`, `client_name.ilike.*${s}*`, `client_email.ilike.*${s}*`];
  const digits = s.replace(/\D/g, "");
  if (digits.length >= 4 && /^[\d\s+.-]+$/.test(s)) parts.push(`client_phone.ilike.*${digits.replace(/^0+/, "")}*`);
  return parts.join(",");
}

/** the pro form's brief, in French for the atelier */
export const BUSINESS = {
  hotel: "Hôtel ou riad", salon: "Salon (coiffure, beauté)", clinic: "Cabinet dentaire ou clinique", restaurant: "Café ou restaurant",
  office: "Bureau ou commerce", architect: "Architecte ou décorateur", other: "Autre",
} as const;
export const DEADLINE = { month: "Moins d'un mois", quarter: "1 à 3 mois", later: "Plus de 3 mois", none: "Pas pressé" } as const;
export const BUDGET = {
  lt20: "Moins de 20 000 DH", "20to50": "20 000 à 50 000 DH", "50to150": "50 000 à 150 000 DH", gt150: "Plus de 150 000 DH", unknown: "Ne sait pas",
} as const;

type BriefLike = { business?: unknown; company?: unknown; pieces?: unknown; deadline?: unknown; budget?: unknown };
const pick = <T extends Record<string, string>>(m: T, k: unknown) => (typeof k === "string" && Object.hasOwn(m, k) ? m[k as keyof T] : null);

/** the brief as label/value rows; tolerant of whatever the database holds */
export function briefRows(b: BriefLike | null | undefined): [string, string][] {
  if (!b || typeof b !== "object") return [];
  const rows: [string, string | null][] = [
    [fr("Société"), typeof b.company === "string" ? b.company : null],
    [fr("Activité"), pick(BUSINESS, b.business)],
    [fr("Pièces"), typeof b.pieces === "number" ? String(b.pieces) : null],
    [fr("Délai"), pick(DEADLINE, b.deadline)],
    [fr("Budget"), pick(BUDGET, b.budget)],

  ];
  return rows.filter((r): r is [string, string] => !!r[1]);
}
