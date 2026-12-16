import { toE164 } from "@/lib/admin/phone";
import type { ViewQuery } from "@/lib/admin/views/query";
import { clientStage, type Stage, type StageEvent } from "./stage";

/**
 * The rows of the clients page (list, board by stage, photo cards), worked out from what the
 * atelier already records. Nothing here is stored: the stage, the amount spent and the last piece
 * follow the requests, quotes and orders, so they can never drift from them.
 *
 * `spent` is a sum of amounts already agreed (an order's `agreed_c`, a web order's `total_c`), in whole MAD, shown
 * to the atelier only. It is not a price and never feeds one (`lib/shop/pricing.ts` prices).
 */

export type ClientRecord = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  kind: "private" | "pro";
  blocked: boolean;
  createdAt: string;
};

type RequestFact = {
  clientId: string;
  status: Extract<StageEvent, { kind: "request" }>["status"];
  source: "configurator" | "contact" | "pro" | "whatsapp";
  /** what was asked for, in a few words */
  topic: string | null;
  at: string;
};
type QuoteFact = { clientId: string; status: Extract<StageEvent, { kind: "quote" }>["status"]; at: string };
type OrderFact = {
  id: string;
  clientId: string;
  status: "confirmed" | "in_production" | "ready" | "out_for_delivery" | "delivered" | "done" | "on_hold" | "cancelled";
  /** centimes */
  agreedC: number;
  at: string;
  deliveredAt: string | null;
  piece: string | null;
};
/** a web shop order: it has no client id, only the phone the customer typed */
type ShopOrderFact = {
  phone: string;
  status: "new" | "confirmed" | "deposit_paid" | "in_production" | "ready" | "delivered" | "cancelled";
  /** centimes, like an order's agreed_c */
  totalC: number;
  at: string;
  piece: string | null;
  /** a public catalogue picture of the piece */
  image: string | null;
};

export type ClientFacts = {
  requests: readonly RequestFact[];
  quotes: readonly QuoteFact[];
  orders: readonly OrderFact[];
  shopOrders: readonly ShopOrderFact[];
};

/** where the client's business came through: the atelier (requests, quotes, orders) or the web shop */
export const CHANNELS = ["atelier", "web"] as const;
export type Channel = (typeof CHANNELS)[number];

export type ClientRow = ClientRecord & {
  cityKey: string;
  stage: Stage;
  /** the latest thing that happened with this client; the file's creation when nothing has */
  lastAt: string;
  /** MAD, cancelled orders left out */
  spent: number;
  channels: Channel[];
  /** the newest piece ordered, else the newest piece asked for */
  piece: string | null;
  /** the atelier order the piece belongs to, so the page can show its workshop photo */
  orderId: string | null;
  /** a catalogue picture, for a piece bought on the web shop */
  image: string | null;
};

/** one filter value per city however it was typed: "Saïdia", " SAIDIA " → `saidia`; no city → `none` */
export function cityKey(city: string | null): string {
  const key = (city ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return key || "none";
}

const later = (a: string, b: string) => (b > a ? b : a);

export function buildClientRows(clients: readonly ClientRecord[], facts: ClientFacts, today: Date): ClientRow[] {
  // Index everything once: the page can hold a thousand clients.
  const byClient = <T extends { clientId: string }>(rows: readonly T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) m.set(r.clientId, [...(m.get(r.clientId) ?? []), r]);
    return m;
  };
  const requests = byClient(facts.requests);
  const quotes = byClient(facts.quotes);
  const orders = byClient(facts.orders);
  const shop = new Map<string, ShopOrderFact[]>();
  for (const s of facts.shopOrders) {
    const phone = toE164(s.phone);
    if (phone) shop.set(phone, [...(shop.get(phone) ?? []), s]);
  }

  return clients.map((c) => {
    const rq = requests.get(c.id) ?? [];
    const qt = quotes.get(c.id) ?? [];
    const od = orders.get(c.id) ?? [];
    const phone = c.phone ? toE164(c.phone) : null;
    const web = (phone && shop.get(phone)) || [];

    const events: StageEvent[] = [
      ...rq.map((r): StageEvent => ({ kind: "request", clientId: c.id, phone: null, at: r.at, status: r.status })),
      ...qt.map((q): StageEvent => ({ kind: "quote", clientId: c.id, phone: null, at: q.at, status: q.status })),
      ...od.map((o): StageEvent => ({ kind: "order", clientId: c.id, phone: null, at: o.at, status: o.status, deliveredAt: o.deliveredAt })),
      ...web.map((s): StageEvent => ({ kind: "order", clientId: null, phone: c.phone, at: s.at, status: s.status, deliveredAt: null })),
    ];

    const lastAt = events.reduce((a, e) => later(a, e.kind === "order" && e.deliveredAt ? later(e.at, e.deliveredAt) : e.at), c.createdAt);

    const keptOrders = od.filter((o) => o.status !== "cancelled");
    const keptWeb = web.filter((s) => s.status !== "cancelled");
    const spent = Math.round((keptOrders.reduce((n, o) => n + o.agreedC, 0) + keptWeb.reduce((n, s) => n + s.totalC, 0)) / 100);

    const channels: Channel[] = [];
    if (rq.length || qt.length || od.length) channels.push("atelier");
    if (web.length) channels.push("web");

    // The newest piece that was not cancelled; with no order yet, the newest piece asked for.
    const pieces = [
      ...keptOrders.map((o) => ({ at: o.at, piece: o.piece, orderId: o.id as string | null, image: null as string | null })),
      ...keptWeb.map((s) => ({ at: s.at, piece: s.piece, orderId: null, image: s.image })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    const asked = [...rq].filter((r) => r.topic).sort((a, b) => b.at.localeCompare(a.at))[0];
    const last = pieces[0] ?? { piece: asked?.topic ?? null, orderId: null, image: null };

    return {
      ...c,
      cityKey: cityKey(c.city),
      stage: clientStage({ id: c.id, phone: c.phone }, events, today),
      lastAt,
      spent,
      channels,
      piece: last.piece,
      orderId: last.orderId,
      image: last.image,
    };
  });
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function matches(r: ClientRow, q: string): boolean {
  if (!q) return true;
  const text = fold(q.trim());
  if ([r.name, r.email ?? "", r.city ?? ""].some((s) => fold(s).includes(text))) return true;
  // "0611 22 33" finds +212 611 22 33 44: compare digits, the leading 0 of a local number dropped
  const digits = q.replace(/\D/g, "").replace(/^0+/, "");
  return digits.length >= 3 && (r.phone ?? "").replace(/\D/g, "").includes(digits);
}

const FIELD: Record<string, (r: ClientRow) => string[]> = {
  stage: (r) => [r.stage],
  city: (r) => [r.cityKey],
  source: (r) => r.channels,
};

const SORT: Record<string, (a: ClientRow, b: ClientRow) => number> = {
  last: (a, b) => a.lastAt.localeCompare(b.lastAt),
  name: (a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }),
  spent: (a, b) => a.spent - b.spent,
};

/** the rows the view shows: searched, filtered (two values of one field mean either), sorted */
export function selectClients(rows: readonly ClientRow[], query: ViewQuery): ClientRow[] {
  const filters = Object.entries(query.f).filter(([field, values]) => FIELD[field] && values.length);
  const cmp = SORT[query.sort.key] ?? SORT.last;
  const dir = query.sort.dir === "desc" ? -1 : 1;
  return rows
    .filter((r) => matches(r, query.q) && filters.every(([field, values]) => FIELD[field](r).some((v) => values.includes(v))))
    .sort((a, b) => dir * cmp(a, b) || SORT.name(a, b) || a.id.localeCompare(b.id));
}
