import { dateFormat } from "@/lib/intl";
import { fr } from "@/lib/admin/i18n/core";
import type { AdminLang } from "@/lib/admin/lang";
import { localToUtc } from "@/lib/admin/time";
import { formatMAD } from "@/lib/money";
import { refusal } from "@/lib/quotes/labels";

export const KINDS = ["measure", "showroom"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABEL: Record<Kind, string> = { measure: "Prise de mesures", showroom: "Rendez-vous au showroom" };
export const isKind = (x: unknown): x is Kind => typeof x === "string" && (KINDS as readonly string[]).includes(x);

export type VisitStatus = "planned" | "done" | "missed" | "cancelled";
/** French, shown through the admin's `t` (ADR 0017) */
export const visitLabel = (s: VisitStatus, kind: Kind) =>
  s === "planned" ? fr("Prévu") : s === "done" ? (kind === "measure" ? fr("Mesures prises") : fr("Venu")) : s === "missed" ? (kind === "measure" ? fr("Client absent") : fr("Pas venu")) : fr("Annulé");
export const visitPill = (s: VisitStatus) => (s === "done" ? "pill pill-ok" : s === "missed" || s === "cancelled" ? "pill pill-bad" : "pill pill-brass");

/** how long each kind lasts unless told otherwise, in minutes */
export const DEFAULT_MINUTES: Record<Kind, number> = { measure: 60, showroom: 30 };
export const DURATIONS = [15, 30, 45, 60, 90, 120, 180];
export const durationLabel = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`);

export type Measure = { label: string; w_mm: number; h_mm: number; note: string | null };
export type VisitInput = { kind?: Kind; request_id?: string; client_id?: string; starts_at: string; minutes: number; address: string | null; city: string | null; staff_id: string | null; note: string | null };

type Get = (k: string) => FormDataEntryValue | null;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (get: Get, k: string, max: number) => {
  const v = get(k);
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
};

/** the booking form, read and checked; a new booking also says what and for whom */
export function parseVisit(get: Get, isNew: boolean): { p: VisitInput } | { error: string } {
  const kind = get("kind");
  if (isNew && !isKind(kind)) return { error: "Choisissez une prise de mesures ou un rendez-vous au showroom." };
  const day = str(get, "day", 10), time = str(get, "time", 5);
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "Choisissez le jour." };
  if (!time || !/^\d{2}:\d{2}$/.test(time)) return { error: "Choisissez l'heure." };
  const at = localToUtc(`${day}T${time}`);
  if (!at) return { error: "Cette date n'existe pas." };
  const minutes = Number(get("minutes") ?? 0);
  if (!DURATIONS.includes(minutes)) return { error: "Choisissez une durée." };
  const staff = str(get, "staff", 36);
  if (staff && !UUID.test(staff)) return { error: "Choisissez qui y va dans la liste." };
  const address = str(get, "address", 300);
  if (isNew && kind === "measure" && !address) return { error: "Écrivez l'adresse où prendre les mesures." };
  const p: VisitInput = { starts_at: at.toISOString(), minutes, address, city: str(get, "city", 80), staff_id: staff, note: str(get, "note", 500) };
  if (isNew) {
    p.kind = kind as Kind;
    const request = str(get, "request", 36), client = str(get, "client", 36);
    if (request && UUID.test(request)) p.request_id = request;
    else if (client && UUID.test(client)) p.client_id = client;
    else return { error: "Ce client n'existe plus." };
  }
  return { p };
}

/** a length typed in centimetres ("80", "80,5", "80.5 cm") as millimetres, or null */
export function cmToMm(s: string): number | null {
  const m = /^\s*(\d{1,3}(?:[.,]\d)?)\s*(?:cm)?\s*$/i.exec(s);
  if (!m) return null;
  return Math.round(Number(m[1].replace(",", ".")) * 10);
}
/** 805 mm as "80,5" */
export const mmToCm = (mm: number) => (mm % 10 ? (mm / 10).toFixed(1).replace(".", ",") : String(mm / 10));
export const sizeLabel = (m: Pick<Measure, "w_mm" | "h_mm">) => `${mmToCm(m.w_mm)} × ${mmToCm(m.h_mm)} cm`;

/** the sizes rows of the "done" panel: blank rows are skipped, a half-filled one is an error */
export function parseMeasures(rows: { label: string; w: string; h: string; note: string }[]): { measures: Measure[] } | { error: string } {
  const out: Measure[] = [];
  for (const [i, r] of rows.entries()) {
    const label = r.label.trim(), note = r.note.trim();
    if (!label && !r.w.trim() && !r.h.trim() && !note) continue;
    const w = cmToMm(r.w), h = cmToMm(r.h);
    if (!label) return { error: `Ligne ${i + 1} : écrivez où va le miroir (entrée, salle de bain…).` };
    if (w === null || h === null) return { error: `Ligne ${i + 1} : la largeur et la hauteur s'écrivent en centimètres, comme 80 ou 80,5.` };
    if (w < 50 || h < 50 || w > 6000 || h > 6000) return { error: `Ligne ${i + 1} : chaque côté fait de 5 cm à 6 m.` };
    out.push({ label: label.slice(0, 80), w_mm: w, h_mm: h, note: note ? note.slice(0, 200) : null });
  }
  if (out.length > 20) return { error: "20 mesures au plus par visite." };
  return { measures: out };
}

/** a quote line for each size taken on the wall, with its price still to set */
export const measureLines = (ms: Measure[]) =>
  ms.map((m) => ({
    kind: "item" as const,
    label: `Miroir sur mesure, ${m.label.toLowerCase()}`,
    detail: [`Dimensions : ${sizeLabel(m)} (mesuré sur place)`, m.note].filter(Boolean).join("\n"),
    qty: 1, unit_c: 0, discount_c: 0,
  }));

/** what a refused booking or step means, in words */
export function visitRefusal(e: { message?: string; code?: string } | null | undefined, detail?: string): string {
  switch (e?.message) {
    case "no_request": return "Une prise de mesures part d'une demande : réservez-la depuis la demande du client.";
    case "no_address": return "Écrivez l'adresse où prendre les mesures.";
    case "request_closed": return "Cette demande est classée perdue : rouvrez-la avant de réserver.";
    case "appointment_closed": return "Ce rendez-vous est passé ou annulé : il ne change plus.";
    case "staff_busy": return detail ? `Cette personne a déjà un rendez-vous à ${detail.replace(":", " h ")} à ce moment-là.` : "Cette personne a déjà un rendez-vous à ce moment-là.";
    case "not_yet": return "Ce rendez-vous n'a pas encore eu lieu.";
    case "bad_measures": return "Une mesure n'est pas valable : chaque côté fait de 5 cm à 6 m.";
    case "bad_move": return "Ce rendez-vous a déjà changé. Rechargez la page.";
    case "bad_appointment": return "Un champ du rendez-vous n'est pas valable.";
    case "bad_date": return "Choisissez une date dans l'année qui vient.";
  }
  return refusal(e, formatMAD, detail);
}

// The calendar -------------------------------------------------------------------------------

/** the Monday of the week of a day, `2026-11-16` */
export function mondayOf(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** the seven days of a week, from its Monday */
export const weekDays = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

const locale = (lang: AdminLang) => (lang === "en" ? "en-GB" : "fr-FR");
const dayFmt = (lang: AdminLang) => dateFormat(locale(lang), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const shortFmt = (lang: AdminLang) => dateFormat(locale(lang), { day: "numeric", month: "long", timeZone: "UTC" });
/** "lundi 16 novembre", "Monday 16 November" */
export const dayName = (day: string, lang: AdminLang = "fr") => dayFmt(lang).format(new Date(`${day}T00:00:00Z`));
/** "16 – 22 novembre" or "30 novembre – 6 décembre" (English: "16 – 22 November") */
export function weekLabel(monday: string, lang: AdminLang = "fr"): string {
  const sun = addDays(monday, 6);
  const f = shortFmt(lang);
  const a = f.format(new Date(`${monday}T00:00:00Z`)), b = f.format(new Date(`${sun}T00:00:00Z`));
  return monday.slice(5, 7) === sun.slice(5, 7) ? `${a.split(" ")[0]} – ${b}` : `${a} – ${b}`;
}


export type CalKind = "delivery" | "install" | "courier" | "measure" | "showroom";
export const CAL_LABEL: Record<CalKind, string> = { delivery: "Livraison", install: "Pose", courier: "Coursier", measure: "Mesures", showroom: "Showroom" };
/** one line of the calendar; `sort` orders a day: a time in minutes, slots at their usual hour, no time last */
export type CalItem = { key: string; day: string; sort: number; when: string; kind: CalKind; who: string; what: string; href: string; done: boolean; person: string | null };
/** when each delivery slot usually starts, to sort it among timed visits */
export const SLOT_START = { morning: 9 * 60, afternoon: 14 * 60, evening: 18 * 60 } as const;

/** the week's items, day by day, each day in time order */
export function byDay(days: string[], items: CalItem[]): Map<string, CalItem[]> {
  const out = new Map(days.map((d) => [d, [] as CalItem[]]));
  for (const i of items) out.get(i.day)?.push(i);
  for (const list of out.values()) list.sort((a, b) => a.sort - b.sort || a.who.localeCompare(b.who, "fr"));
  return out;
}
