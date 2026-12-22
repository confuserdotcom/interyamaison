/**
 * The next free atelier slot (CON-388): the week the atelier can start making a new
 * made-to-order piece. The owner sets it in Réglages boutique; the site shows it only while it is
 * true, so it never becomes fake urgency:
 *   - nothing set, or a date that cannot be read: nothing shown;
 *   - not updated for 14 days: nothing shown (a stale date is worse than none);
 *   - a week already over: nothing shown;
 *   - this week: "cette semaine"; a later week: "semaine du 12 janvier".
 * Weeks start on Monday and "today" is Oujda's day (Africa/Casablanca), not the server's.
 */

export type NextSlot = {
  /** any day of the free week, YYYY-MM-DD; "" when the owner has set nothing */
  week: string;
  /** when the owner last saved it, ISO time; "" when never */
  setAt: string;
};

export const NO_SLOT: NextSlot = { week: "", setAt: "" };

/** after this long without an update the slot hides itself */
export const SLOT_STALE_DAYS = 14;

const DAY = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** a YYYY-MM-DD day as UTC midnight, or null when it is not a real day */
const dayMs = (d: string): number | null => {
  if (!ISO_DAY.test(d)) return null;
  const ms = Date.parse(`${d}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === d ? ms : null;
};

/** today in Oujda, YYYY-MM-DD */
export const oujdaDay = (now: Date): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** the Monday of the week holding `d` (YYYY-MM-DD), or null */
export function mondayOf(d: string): string | null {
  const ms = dayMs(d);
  if (ms === null) return null;
  const fromMonday = (new Date(ms).getUTCDay() + 6) % 7;
  return new Date(ms - fromMonday * DAY).toISOString().slice(0, 10);
}

export type SlotShown = { when: "this-week" } | { when: "week"; monday: string };

/** what the site may say about the slot right now, or null for nothing */
export function slotToShow(slot: NextSlot | undefined, now: Date): SlotShown | null {
  if (!slot) return null;
  const monday = mondayOf(slot.week);
  const setAt = Date.parse(slot.setAt);
  if (!monday || !Number.isFinite(setAt)) return null;
  if (now.getTime() - setAt > SLOT_STALE_DAYS * DAY) return null;
  const thisMonday = mondayOf(oujdaDay(now))!;
  if (monday < thisMonday) return null;
  return monday === thisMonday ? { when: "this-week" } : { when: "week", monday };
}

/** "12 janvier" / "12 January", with the year only when it is not this year's */
const dayName = (monday: string, lang: "fr" | "en", now: Date): string => {
  const sameYear = monday.slice(0, 4) === oujdaDay(now).slice(0, 4);
  return new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }), timeZone: "UTC" })
    .format(new Date(`${monday}T00:00:00Z`));
};

/**
 * The sentence, or null. `cart`: on the checkout, where some pieces may be in stock, so it says
 * which pieces it is about. Wording is a draft for the owner (hand-over CON-388).
 */
export function slotLine(slot: NextSlot | undefined, lang: "fr" | "en", now: Date, cart = false): string | null {
  const s = slotToShow(slot, now);
  if (!s) return null;
  const when = s.when === "this-week"
    ? (lang === "fr" ? "cette semaine" : "this week")
    : (lang === "fr" ? `semaine du ${dayName(s.monday, lang, now)}` : `week of ${dayName(s.monday, lang, now)}`);
  if (lang === "fr") return cart ? `Pièces sur commande : prochain départ en fabrication ${when}.` : `Prochain départ en fabrication : ${when}.`;
  return cart ? `Made-to-order pieces: next start in the workshop ${when}.` : `Next start in the workshop: ${when}.`;
}

/**
 * The checkout's slot line, only for a cart that holds at least one made-to-order piece: an empty
 * cart or one of in-stock pieces waits for no atelier slot, so it is told nothing.
 */
export const cartSlotLine = (line: string | null, lines: readonly { madeToOrder: boolean }[]): string | null =>
  line && lines.some((l) => l.madeToOrder) ? line : null;
