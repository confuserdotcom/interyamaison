/**
 * A suggested next free atelier slot (CON-409), worked out from the orders on the production
 * board. It is only a suggestion: the card on Réglages boutique shows it with one button to use it,
 * and nothing reaches the site until the owner saves a week (CON-388, `lib/shop/nextSlot.ts`).
 *
 * The rule, so the owner can check it by hand on the board:
 *   - an order holds a bench until its promised date (`due_on`, set from its lead time);
 *   - only "À lancer" and "En fabrication" count: a ready order is made, a paused one holds no bench;
 *   - an order with no promised date is counted as UNDATED_LEAD_DAYS after it was entered;
 *   - a date already gone by (a late order) still holds this week: the piece is not made yet;
 *   - the atelier makes ATELIER_AT_ONCE orders at the same time, so the free week is the first
 *     week, from this one on, in which fewer than that many orders are still being made;
 *   - and each order needs a bench for about a week (the usual lead time is 5 to 10 days), so the
 *     orders in hand fill floor(orders / ATELIER_AT_ONCE) whole weeks from this one: a pile of
 *     late orders pushes the week out even though their dates say "this week".
 * The suggestion is the later of the two.
 */

import { mondayOf } from "./nextSlot";

/** orders the atelier makes side by side; a working number until the owner gives the real one */
export const ATELIER_AT_ONCE = 3;
/** an undated order: the longest usual lead time in the catalogue (6 to 10 days) */
export const UNDATED_LEAD_DAYS = 10;

/** what is read of each board row; no price, no client */
export type SlotBoardRow = { status: string; due_on: string | null; created_at: string };

export type SlotSuggestion = {
  /** the Monday of the suggested week, YYYY-MM-DD */
  monday: string;
  /** orders counted (À lancer and En fabrication) */
  counted: number;
  /** orders left out because their dates cannot be read */
  skipped: number;
};

const COUNTED = new Set(["confirmed", "in_production"]);
const DAY = 86_400_000;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** the suggestion for `today` (Oujda's day, YYYY-MM-DD), or null when today cannot be read */
export function suggestSlot(rows: readonly SlotBoardRow[], today: string): SlotSuggestion | null {
  const thisMonday = mondayOf(today);
  if (!thisMonday) return null;

  // the Monday of the last week each counted order holds a bench
  const ends: string[] = [];
  let skipped = 0;
  for (const r of rows) {
    if (!COUNTED.has(r.status)) continue;
    const created = typeof r.created_at === "string" ? r.created_at.slice(0, 10) : "";
    const end = r.due_on ? r.due_on : mondayOf(created) ? addDays(created, UNDATED_LEAD_DAYS) : null;
    const monday = end ? mondayOf(end) : null;
    if (!monday) { skipped++; continue; }
    ends.push(monday < thisMonday ? thisMonday : monday);
  }

  // busy in a week = orders whose last week is that week or later; it only falls as weeks pass, so
  // the first free week is the one after the ATELIER_AT_ONCE-th latest end
  ends.sort().reverse();
  const nth = ends[ATELIER_AT_ONCE - 1];
  const byDates = nth ? addDays(nth, 7) : thisMonday;
  const byBenches = addDays(thisMonday, 7 * Math.floor(ends.length / ATELIER_AT_ONCE));
  return { monday: byDates > byBenches ? byDates : byBenches, counted: ends.length, skipped };
}
