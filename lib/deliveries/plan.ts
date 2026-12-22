import { fr } from "@/lib/admin/i18n/core";
import { parseMAD } from "@/lib/money";

/** how a delivery goes (same as the database enum) */
export const MODES = ["van", "courier"] as const;
export type Mode = (typeof MODES)[number];
export const MODE_LABEL: Record<Mode, string> = { van: "Notre camionnette", courier: "Coursier" };

export const DELIVERY_STATUSES = ["planned", "out", "delivered", "cancelled"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
/** the team's words; "out" reads differently for a courier, who has the parcel */
export const deliveryLabel = (s: DeliveryStatus, mode: Mode) =>
  s === "planned" ? fr("Prévue") : s === "out" ? (mode === "van" ? fr("En route") : fr("Chez le coursier")) : s === "delivered" ? fr("Livrée") : fr("Annulée");

export const deliveryPill = (s: DeliveryStatus) =>
  s === "delivered" ? "pill pill-ok" : s === "cancelled" ? "pill pill-bad" : s === "out" ? "pill pill-brass" : "pill";

export const SLOTS = ["morning", "afternoon", "evening"] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_LABEL: Record<Slot, string> = { morning: "Matin", afternoon: "Après-midi", evening: "Soir" };
export const isSlot = (x: unknown): x is Slot => typeof x === "string" && (SLOTS as readonly string[]).includes(x);

/** couriers Moroccan workshops use; any other name can be typed */
export const COURIERS = ["Amana", "CTM Messagerie", "Sendit"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** what the database's save_delivery() takes */
export type DeliveryInput = {
  mode: Mode;
  planned_on: string | null;
  slot: Slot | null;
  address: string | null;
  city: string | null;
  driver_id: string | null;
  install: boolean;
  courier: string | null;
  tracking: string | null;
  tracking_url: string | null;
  fee_c: number;
  cod_c: number;
  note: string | null;
  items: string[];
};

type Get = (k: string) => unknown;
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** a day that exists on the calendar, `2026-11-19` */
export function isDay(s: string): boolean {
  if (!DAY.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** a link to a courier's own tracking page: https only, nothing a browser would run */
export function trackingLink(s: string): string | null {
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && s.length <= 400 && !/[\s<>"]/.test(s) ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * The delivery form, checked before it reaches the database. Fields that don't
 * belong to the mode (a slot for a courier, a fee for the van) are dropped.
 */
export function parseDelivery(get: Get, items: unknown[]): { p: DeliveryInput } | { error: string } {
  const mode = get("mode");
  if (mode !== "van" && mode !== "courier") return { error: fr("Choisissez la camionnette ou un coursier.") };
  const van = mode === "van";
  const day = text(get("planned_on"));
  if (day && !isDay(day)) return { error: fr("La date n'est pas valable.") };
  const slot = text(get("slot"));
  if (van && slot && !isSlot(slot)) return { error: fr("Choisissez matin, après-midi ou soir.") };
  const address = text(get("address")), city = text(get("city")), note = text(get("note"));
  if (address.length > 300) return { error: fr("L'adresse est trop longue (300 caractères au plus).") };
  if (city.length > 80) return { error: fr("La ville est trop longue.") };
  if (note.length > 500) return { error: fr("La note est trop longue (500 caractères au plus).") };
  const driver = text(get("driver_id"));
  if (van && driver && !UUID.test(driver)) return { error: fr("Choisissez qui part livrer dans la liste.") };

  const courier = text(get("courier")), tracking = text(get("tracking")), url = text(get("tracking_url"));
  let fee = 0, cod = 0, link: string | null = null;
  if (!van) {
    if (!courier) return { error: fr("Écrivez le nom du coursier (Amana, CTM…).") };
    if (courier.length > 60) return { error: fr("Le nom du coursier est trop long.") };
    if (tracking.length > 60) return { error: fr("Le numéro de suivi est trop long.") };
    link = trackingLink(url);
    if (url && !link) return { error: fr("Le lien de suivi doit commencer par https://.") };
    const f = text(get("fee")), c = text(get("cod"));
    const fp = f ? parseMAD(f) : 0, cp = c ? parseMAD(c) : 0;
    if (fp === null) return { error: fr("Le prix du coursier n'est pas un montant.") };
    if (cp === null) return { error: fr("Le montant à encaisser n'est pas un montant.") };
    fee = fp; cod = cp;
  }
  const picked = [...new Set(items.filter((x): x is string => typeof x === "string" && UUID.test(x)))];

  return {
    p: {
      mode, planned_on: day || null, slot: van && isSlot(slot) ? slot : null,
      address: address || null, city: city || null, driver_id: van && driver ? driver : null,
      install: van && get("install") === "on",
      courier: van ? null : courier, tracking: van ? null : tracking || null, tracking_url: van ? null : link,
      fee_c: fee, cod_c: cod, note: note || null, items: picked,
    },
  };
}

/** a delivery as the deliveries page groups it */
export type Dated = { status: DeliveryStatus; planned_on: string | null; mode: Mode };

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** late: its day has gone by and it hasn't arrived (a parcel with a courier counts once the day passes) */
export const isLateDelivery = (d: Dated, today: string) =>
  (d.status === "planned" || d.status === "out") && !!d.planned_on && d.planned_on < today && !(d.mode === "courier" && d.status === "out");

export type DayGroup = "late" | "today" | "tomorrow" | "week" | "later" | "undated" | "courier";

/** the one group a delivery still to make belongs to (home page, deliveries list) */
export function dayGroup(d: Dated, today: string): DayGroup {
  if (d.mode === "courier" && d.status === "out") return "courier";
  if (!d.planned_on) return "undated";
  if (d.planned_on < today) return "late";
  if (d.planned_on === today) return "today";
  if (d.planned_on === addDays(today, 1)) return "tomorrow";
  return d.planned_on <= addDays(today, 7) ? "week" : "later";
}

/**
 * Deliveries still to make, by group: late, today, tomorrow, the rest of the
 * week, later, with no date, and parcels with a courier.
 */
export function groupDeliveries<T extends Dated>(list: T[], today: string) {
  const g: Record<DayGroup, T[]> = { late: [], today: [], tomorrow: [], week: [], later: [], undated: [], courier: [] };
  for (const d of list) if (d.status === "planned" || d.status === "out") g[dayGroup(d, today)].push(d);
  return g;
}
