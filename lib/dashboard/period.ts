// The dashboard's period: this week, this month, this year, or two dates typed by hand.
// Days are Oujda's calendar days (`2026-11-19`); the database turns them into instants.

import type { AdminLang } from "@/lib/admin/lang";
import { fr } from "@/lib/admin/i18n/core";

export const PERIODS = { week: fr("Cette semaine"), month: fr("Ce mois"), year: fr("Cette année"), custom: fr("Autre période") } as const;
export type PeriodKind = keyof typeof PERIODS;

export type Period = { kind: PeriodKind; from: string; to: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MS = 86_400_000;

const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => fromMs(toMs(d) + n * MS);
export const daysBetween = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / MS) + 1;

/** a real calendar day, not 2026-02-30 */
export const isDay = (s: unknown): s is string => typeof s === "string" && DAY.test(s) && fromMs(toMs(s)) === s;

/** the longest period one page adds up: ten years */
export const MAX_DAYS = 3661;

/**
 * What the address asks for, made safe: an unknown kind is "month", a custom period with
 * bad or reversed dates falls back to this month, and nothing runs past today.
 */
export function readPeriod(q: { p?: string; from?: string; to?: string }, today: string): Period & { error?: string } {
  const kind: PeriodKind = q.p && q.p in PERIODS ? (q.p as PeriodKind) : "month";
  if (kind === "week") {
    const dow = (new Date(toMs(today)).getUTCDay() + 6) % 7; // Monday is 0
    return { kind, from: addDays(today, -dow), to: today };
  }
  if (kind === "year") return { kind, from: `${today.slice(0, 4)}-01-01`, to: today };
  if (kind === "custom") {
    const { from, to } = q;
    if (!isDay(from) || !isDay(to)) return { ...readPeriod({}, today), error: fr("Choisissez deux dates valables.") };
    if (to < from) return { ...readPeriod({}, today), error: fr("La date de fin est avant la date de début.") };
    if (daysBetween(from, to) > MAX_DAYS) return { ...readPeriod({}, today), error: fr("Dix ans au plus.") };
    return { kind, from, to };
  }
  return { kind: "month", from: `${today.slice(0, 7)}-01`, to: today };
}

/** the same number of days just before, to compare with */
export function previous(p: { from: string; to: string }): { from: string; to: string } {
  const n = daysBetween(p.from, p.to);
  return { from: addDays(p.from, -n), to: addDays(p.from, -1) };
}

const MONTH: Record<AdminLang, string[]> = {
  fr: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};
const month = (d: string, lang: AdminLang) => MONTH[lang][Number(d.slice(5, 7)) - 1];

/** `1 nov. 2026` (`1 Nov 2026` in English) */
export const dayLabel = (d: string, lang: AdminLang = "fr") => `${Number(d.slice(8))} ${month(d, lang)} ${d.slice(0, 4)}`;

/** `1 – 19 nov. 2026`, `28 oct. – 3 nov. 2026`, `19 nov. 2026` */
export function periodLabel(from: string, to: string, lang: AdminLang = "fr"): string {
  if (from === to) return dayLabel(from, lang);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))} – ${dayLabel(to, lang)}`;
  if (from.slice(0, 4) === to.slice(0, 4)) return `${dayLabel(from, lang).slice(0, -5)} – ${dayLabel(to, lang)}`;
  return `${dayLabel(from, lang)} – ${dayLabel(to, lang)}`;
}

/** a chart bar's name: the day, the week's Monday, or the month */
export function bucketLabel(from: string, bucket: "day" | "week" | "month", lang: AdminLang = "fr"): string {
  if (bucket === "month") return `${month(from, lang)} ${from.slice(2, 4)}`;
  const d = `${Number(from.slice(8))} ${month(from, lang)}`;
  if (bucket === "day") return d;
  return lang === "fr" ? `sem. du ${d}` : `wk of ${d}`;
}

/**
 * How a figure moved since the period before, in whole percent; null when there is
 * nothing to compare with (the period before was zero).
 */
export function change(now: number, before: number): number | null {
  if (!before) return null;
  return Math.round(((now - before) / Math.abs(before)) * 100);
}

/** a step of the funnel as a share of the one before, in whole percent */
export const rate = (n: number, of: number): number | null => (of > 0 ? Math.round((n / of) * 100) : null);
