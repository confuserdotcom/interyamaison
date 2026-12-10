// A client's page (CON-74): the ONE thing to do next for this client, and which sections lead.
// Pure: the page passes in what it read; tests in next.test.ts. Mirrors lib/orders/next.ts.
import { QUOTE_CHASE_DAYS } from "./stage";

export type ClientFacts = {
  blocked: boolean;
  requests: readonly { number: string; status: "new" | "waiting" | "quoted" | "won" | "lost" | "spam"; at: string }[];
  quotes: readonly { number: string; status: "draft" | "sent" | "accepted" | "declined" | "superseded"; at: string }[];
  /** atelier and web orders together; `left` = money still to collect */
  orders: readonly { kind: "atelier" | "web"; number: string; href: string; status: string; left: boolean; at: string }[];
  /** visits planned from today on */
  upcomingVisits: number;
};

export type ClientNext =
  | { kind: "reply" | "confirm" | "finish-quote" | "collect" | "chase" | "follow"; number: string; href: string }
  | { kind: "new-quote" };

const DONE = new Set(["delivered", "done"]);
const newest = <T extends { at: string }>(xs: readonly T[]) => [...xs].sort((a, b) => b.at.localeCompare(a.at))[0];
const DAY = 86_400_000;

/**
 * In order: answer a new request, confirm a web order, finish a draft quote, collect money owed
 * on delivered work, chase a quote unanswered for QUOTE_CHASE_DAYS, follow an order being made.
 * Otherwise a new quote. A blocked client gets none (their requests go to "Indésirables").
 */
export function clientNext(f: ClientFacts, today: Date): ClientNext | null {
  if (f.blocked) return null;
  const req = newest(f.requests.filter((r) => r.status === "new"));
  if (req) return { kind: "reply", number: req.number, href: `/admin/requests/${req.number}` };
  const web = newest(f.orders.filter((o) => o.kind === "web" && o.status === "new"));
  if (web) return { kind: "confirm", number: web.number, href: web.href };
  const draft = newest(f.quotes.filter((q) => q.status === "draft"));
  if (draft) return { kind: "finish-quote", number: draft.number, href: `/admin/quotes/${draft.number}` };
  const owed = newest(f.orders.filter((o) => o.left && DONE.has(o.status)));
  if (owed) return { kind: "collect", number: owed.number, href: owed.href };
  const late = newest(f.quotes.filter((q) => q.status === "sent" && (today.getTime() - Date.parse(q.at)) / DAY >= QUOTE_CHASE_DAYS));
  if (late) return { kind: "chase", number: late.number, href: `/admin/quotes/${late.number}` };
  const open = newest(f.orders.filter((o) => !DONE.has(o.status) && o.status !== "cancelled"));
  if (open) return { kind: "follow", number: open.number, href: open.href };
  return { kind: "new-quote" };
}

export const SECTIONS = ["orders", "quotes", "requests", "visits"] as const;
export type SectionKey = (typeof SECTIONS)[number];
export type RankedSection = { key: SectionKey; live: boolean; empty: boolean };

const HOME: Record<ClientNext["kind"], SectionKey> = {
  reply: "requests", confirm: "orders", "finish-quote": "quotes", collect: "orders", chase: "quotes", follow: "orders", "new-quote": "quotes",
};

/**
 * Instead of equal cards: the section that holds the main action, then sections with work still
 * open, then those with only history, then empty ones (which the page shows as one quiet line).
 */
export function rankSections(f: ClientFacts, next: ClientNext | null): RankedSection[] {
  const live: Record<SectionKey, boolean> = {
    orders: f.orders.some((o) => o.status !== "cancelled" && (o.left || !DONE.has(o.status))),
    quotes: f.quotes.some((q) => q.status === "draft" || q.status === "sent"),
    requests: f.requests.some((r) => r.status === "new" || r.status === "waiting"),
    visits: f.upcomingVisits > 0,
  };
  const empty: Record<SectionKey, boolean> = {
    orders: f.orders.length === 0, quotes: f.quotes.length === 0, requests: f.requests.length === 0, visits: f.upcomingVisits === 0,
  };
  // the main action's section leads only when it has something in it ("new-quote" on an empty page does not)
  const lead = next && next.kind !== "new-quote" ? HOME[next.kind] : null;
  const score = (k: SectionKey) => (k === lead ? 0 : live[k] ? 1 : empty[k] ? 3 : 2);
  return SECTIONS.map((key, i) => ({ key, i, s: score(key) }))
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map(({ key }) => ({ key, live: live[key], empty: empty[key] }));
}
