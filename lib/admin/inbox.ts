// The one Inbox (CON-41, docs/specs/2026-12-03-admin-redesign.md): atelier requests, shop leads,
// web orders to confirm, reviews and after-sales cases in one list, so nobody has to know which
// system a message came from before finding it. Pure, so it is tested without a database
// (inbox.test.ts); the page reads each source, turns rows into InboxItems and hands them here.

export type InboxKind = "request" | "lead" | "shop" | "review" | "sav";
export const INBOX_KINDS: InboxKind[] = ["request", "lead", "shop", "review", "sav"];

export type InboxState = "todo" | "doing" | "done";

/**
 * Each kind's statuses by state. Leads have no status column, only `handled`, so they read as
 * "open" and "handled". A web order leaves the Inbox once confirmed and paid: from then on it is
 * work for Orders, so only "new" and "confirmed" are listed here. "spam" is in no state: the
 * view (lib/requests/view.ts) shows it only when asked for.
 */
const STATES: Record<InboxKind, Record<InboxState, readonly string[]>> = {
  request: { todo: ["new", "waiting"], doing: ["quoted"], done: ["won", "lost"] },
  lead: { todo: ["open"], doing: [], done: ["handled"] },
  shop: { todo: ["new"], doing: ["confirmed"], done: [] },
  review: { todo: ["new"], doing: [], done: ["approved", "hidden"] },
  sav: { todo: ["open"], doing: ["in_progress"], done: ["resolved"] },
};

export function stateOf(kind: InboxKind, status: string): InboxState | null {
  for (const s of ["todo", "doing", "done"] as const) if (STATES[kind][s].includes(status)) return s;
  return null;
}

/** every status the Inbox lists for one kind: the page reads only these from the database */
export const statusesOf = (kind: InboxKind): string[] => Object.values(STATES[kind]).flat();

export type InboxItem = {
  key: string;
  kind: InboxKind;
  /** D-2026-0012, INT-ABC123, SAV-…; null for a lead */
  ref: string | null;
  /** the client's name; empty when they gave none, and the page says so in its language */
  who: string;
  phone: string | null;
  /** the topic, the message's start, the stars */
  summary: string | null;
  /** when it came in (ISO) */
  at: string;
  status: string;
  late: boolean;
  href: string;
  /** extra pills: "Doublon possible", the request's source */
  tags: { label: string; tone?: "bad" | "brass" }[];
};

const DAY = 24 * 3_600_000;

/**
 * A client waited a day for us: shown in red, and counted on its section. Only what waits on the team can be late; a
 * review is good news, and work already under way has its own deadlines on Orders.
 */
export function isInboxLate(kind: InboxKind, status: string, at: string, answered: boolean, now: Date): boolean {
  if (kind === "review" || answered || stateOf(kind, status) !== "todo") return false;
  return now.getTime() - new Date(at).getTime() >= DAY;
}

/** late first, the longest-waiting on top; then the newest */
export function sortInbox<T extends InboxItem>(items: readonly T[]): T[] {
  const t = (i: T) => new Date(i.at).getTime();
  return [...items].sort((a, b) =>
    a.late !== b.late ? (a.late ? -1 : 1) : a.late ? t(a) - t(b) || a.key.localeCompare(b.key) : t(b) - t(a) || a.key.localeCompare(b.key));
}
