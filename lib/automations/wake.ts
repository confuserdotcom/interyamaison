/** Waking the timed work (CON-433, ADR 0038): the ticket's form, and when the last run is too old. */

/** the ticket in `Authorization: Ticket <64 hex characters>`, or null; anything else never reaches the database */
export const ticketOf = (header: string | null): string | null => /^Ticket ([0-9a-f]{64})$/.exec(header ?? "")?.[1] ?? null;

/** past this, Réglages says that messages may go out late */
export const LATE_AFTER_MS = 3_600_000;

export type LastRun = { state: "ok" | "late"; at: string } | { state: "never" };

/** the last run that went to its end, seen from `now` */
export function lastRun(at: string | null | undefined, now: Date = new Date()): LastRun {
  if (!at) return { state: "never" };
  return { state: now.getTime() - new Date(at).getTime() > LATE_AFTER_MS ? "late" : "ok", at };
}
