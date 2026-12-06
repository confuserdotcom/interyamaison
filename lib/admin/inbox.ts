// The one Inbox (CON-41, docs/specs/2026-12-03-admin-redesign.md): atelier requests, shop leads,
// web orders to confirm, reviews and after-sales cases in one list, so nobody has to know which
// system a message came from before finding it. Pure, so it is tested without a database
// (inbox.test.ts); the page reads each source, turns rows into InboxItems and hands them here.

export type InboxKind = "request" | "lead" | "shop" | "review" | "sav";
export const INBOX_KINDS: InboxKind[] = ["request", "lead", "shop", "review", "sav"];

export type InboxTab = "todo" | "doing" | "all";
export const INBOX_TABS: InboxTab[] = ["todo", "doing", "all"];
type State = "todo" | "doing" | "done";

/**
 * Each kind's statuses by state. Leads have no status column, only `handled`, so they read as
 * "open" and "handled". A web order leaves the Inbox once confirmed and paid: from then on it is
 * work for Orders, so only "new" and "confirmed" are listed here. "spam" is in no state: it shows
 * only when asked for, so junk never fills Tout.
 */
const STATES: Record<InboxKind, Record<State, readonly string[]>> = {
  request: { todo: ["new", "waiting"], doing: ["quoted"], done: ["won", "lost"] },
  lead: { todo: ["open"], doing: [], done: ["handled"] },
  shop: { todo: ["new"], doing: ["confirmed"], done: [] },
  review: { todo: ["new"], doing: [], done: ["approved", "hidden"] },
  sav: { todo: ["open"], doing: ["in_progress"], done: ["resolved"] },
};

export function stateOf(kind: InboxKind, status: string): State | null {
  for (const s of ["todo", "doing", "done"] as const) if (STATES[kind][s].includes(status)) return s;
  return null;
}

/** the statuses one tab reads for one kind; a chosen status overrides the tab */
export function statusesFor(kind: InboxKind, tab: InboxTab, status?: string | null): string[] {
  if (status) return [status];
  const s = STATES[kind];
  return tab === "all" ? [...s.todo, ...s.doing, ...s.done] : [...s[tab]];
}

export type InboxItem = {
  key: string;
  kind: InboxKind;
  /** D-2026-0012, INT-ABC123, SAV-…; null for a lead */
  ref: string | null;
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

export type InboxQuery = {
  tab: InboxTab;
  kind: InboxKind | null;
  /** one exact status, set by the old request tabs (?tab=spam) */
  status: string | null;
  /** request-only filters, kept from the old list */
  source: "configurator" | "contact" | "pro" | "whatsapp" | null;
  who: "me" | "none" | null;
  q: string;
  page: number;
};

/** the old /admin/requests tabs, so bookmarks, push links and e2e scripts keep working */
const LEGACY: Record<string, { tab: InboxTab; status: string }> = {
  new: { tab: "todo", status: "new" },
  waiting: { tab: "todo", status: "waiting" },
  quoted: { tab: "doing", status: "quoted" },
  won: { tab: "all", status: "won" },
  lost: { tab: "all", status: "lost" },
  spam: { tab: "all", status: "spam" },
};

const SOURCES = ["configurator", "contact", "pro", "whatsapp"] as const;
const MAX_PAGE = 10;
const MAX_Q = 60;

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function readInbox(sp: Params): InboxQuery {
  const rawTab = one(sp.tab);
  const legacy = Object.hasOwn(LEGACY, rawTab) ? LEGACY[rawTab] : null;
  const tab: InboxTab = legacy?.tab ?? ((INBOX_TABS as string[]).includes(rawTab) ? (rawTab as InboxTab) : "todo");
  const rawKind = one(sp.kind);
  const kind: InboxKind | null = legacy ? "request" : (INBOX_KINDS as string[]).includes(rawKind) ? (rawKind as InboxKind) : null;
  const rawSource = one(sp.source);
  const rawWho = one(sp.who);
  const n = Math.floor(Number(one(sp.page)));
  return {
    tab,
    kind,
    status: legacy?.status ?? null,
    source: (SOURCES as readonly string[]).includes(rawSource) ? (rawSource as InboxQuery["source"]) : null,
    who: rawWho === "me" || rawWho === "none" ? rawWho : null,
    q: one(sp.q).trim().slice(0, MAX_Q),
    page: Number.isFinite(n) ? Math.max(1, Math.min(MAX_PAGE, n)) : 1,
  };
}

export type InboxChange = Partial<{ tab: InboxTab; kind: InboxKind | null; source: InboxQuery["source"]; who: InboxQuery["who"]; q: string; page: number }>;

/** the same Inbox with one thing changed; defaults drop out, and any change goes back to page 1 */
export function inboxHref(cur: InboxQuery, patch: InboxChange): string {
  const next = { ...cur, page: 1, ...patch };
  const p = new URLSearchParams();
  if (next.tab !== "todo") p.set("tab", next.tab);
  if (next.kind) p.set("kind", next.kind);
  if (next.source) p.set("source", next.source);
  if (next.who) p.set("who", next.who);
  if (next.q) p.set("q", next.q);
  if (next.page > 1) p.set("page", String(next.page));
  const s = p.toString();
  return `/admin/requests${s ? `?${s}` : ""}`;
}

const DAY = 24 * 3_600_000;

/**
 * A client waited a day for us: red, and on top. Only what waits on the team can be late; a
 * review is good news, and work already under way has its own deadlines on Orders.
 */
export function isInboxLate(kind: InboxKind, status: string, at: string, answered: boolean, now: Date): boolean {
  if (kind === "review" || answered || stateOf(kind, status) !== "todo") return false;
  return now.getTime() - new Date(at).getTime() >= DAY;
}

/** late first, the longest-waiting on top; then the newest, so what just came in is never on page 2 */
export function sortInbox(items: InboxItem[]): InboxItem[] {
  const t = (i: InboxItem) => new Date(i.at).getTime();
  return [...items].sort((a, b) =>
    a.late !== b.late ? (a.late ? -1 : 1) : a.late ? t(a) - t(b) || a.key.localeCompare(b.key) : t(b) - t(a) || a.key.localeCompare(b.key));
}

export function pageOf<T>(all: T[], page: number, size: number): { items: T[]; more: boolean } {
  const start = (page - 1) * size;
  return { items: all.slice(start, start + size), more: all.length > start + size };
}
