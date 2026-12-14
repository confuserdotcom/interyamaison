// The Orders list as a view (CON-133, ADR 0007): filter, search, sort and group in the address,
// worked out here on plain rows so the page only reads and draws.
//
// The page reads both order tables (`lib/orders/list.ts`), turns each row into an `OrderItem`
// with the facts people filter on (stage, money left, promised date, client), then calls
// `selectOrders` and `groupOrders`. Pure on purpose: every rule below has a test.

import { z } from "zod";
import { defineView, type ViewQuery, writeView } from "@/lib/admin/views/query";
import { type ListRow, webLeft } from "./list";

/**
 * Where an order stands, one stage each, in the order the list shows them. The old tabs overlapped
 * ("À encaisser" held open and delivered orders); here money left is its own filter (`pay`).
 */
export const ORDER_STAGES = ["confirm", "open", "delivered", "cancelled"] as const;
export type OrderStage = (typeof ORDER_STAGES)[number];
export const ORDER_SOURCES = ["atelier", "site"] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];
export const PAYS = ["due", "paid"] as const;
export type Pay = (typeof PAYS)[number];
/** the promised day against today, Monday to Sunday weeks; `past` is a finished order's old date */
export const PROMISED = ["overdue", "week", "next", "later", "past", "none"] as const;
export type Promised = (typeof PROMISED)[number];

/** what the filter and group menus say, fr and en */
export const ORDER_LABEL = {
  fields: {
    stage: { fr: "Étape", en: "Stage" },
    source: { fr: "Origine", en: "Source" },
    pay: { fr: "Paiement", en: "Payment" },
    promised: { fr: "Promise", en: "Promised" },
    client: { fr: "Client", en: "Client" },
  },
  stage: {
    confirm: { fr: "À confirmer", en: "To confirm" },
    open: { fr: "En cours", en: "Open" },
    delivered: { fr: "Livrées", en: "Delivered" },
    cancelled: { fr: "Annulées", en: "Cancelled" },
  },
  source: { atelier: { fr: "Atelier", en: "Workshop" }, site: { fr: "Site", en: "Website" } },
  pay: { due: { fr: "Reste à encaisser", en: "Money to collect" }, paid: { fr: "Payée", en: "Paid" } },
  promised: {
    overdue: { fr: "En retard", en: "Late" },
    week: { fr: "Cette semaine", en: "This week" },
    next: { fr: "Semaine prochaine", en: "Next week" },
    later: { fr: "Plus tard", en: "Later" },
    past: { fr: "Date passée", en: "Date gone by" },
    none: { fr: "Sans date", en: "No date" },
  },
} as const satisfies {
  fields: Record<string, Record<"fr" | "en", string>>;
  stage: Record<OrderStage, Record<"fr" | "en", string>>;
  source: Record<OrderSource, Record<"fr" | "en", string>>;
  pay: Record<Pay, Record<"fr" | "en", string>>;
  promised: Record<Promised, Record<"fr" | "en", string>>;
};

/** `p-` and the phone's last nine digits, else `n-` and the name as a slug: never `,` or `:` */
const CLIENT_KEY = /^(p-\d{6,15}|n-[a-z0-9-]{1,58}|none)$/;

export const ordersView = defineView({
  layouts: ["list"],
  filters: {
    stage: z.enum(ORDER_STAGES),
    source: z.enum(ORDER_SOURCES),
    pay: z.enum(PAYS),
    promised: z.enum(PROMISED),
    client: z.string().regex(CLIENT_KEY),
  },
  sorts: ["created", "due", "left"],
  groups: ["stage", "source", "promised", "client"],
  defaults: { view: "list", sort: "-created", group: "stage" },
});

/** one order as the list filters, sorts and groups it; `row` keeps what the cells draw */
export type OrderItem = {
  /** the row's key and its selection id: the atelier order's id, or the web reference */
  id: string;
  number: string;
  href: string;
  source: OrderSource;
  createdAt: string;
  client: string;
  clientKey: string;
  phone: string | null;
  city: string | null;
  stage: OrderStage;
  pay: Pay | null;
  /** still to collect, in centimes (web amounts are whole dirhams, so × 100) */
  leftC: number;
  due: string | null;
  promised: Promised;
  /** a ready atelier order, which can be ticked and planned from the list (CON-124) */
  plannable: boolean;
  row: ListRow;
};

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function clientKey(name: string | null, phone: string | null): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length >= 6) return `p-${digits.slice(-9)}`;
  const slug = plain(name ?? "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 58).replace(/-+$/, "");
  return slug ? `n-${slug}` : "none";
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** `today` and `due` are local days (YYYY-MM-DD, Africa/Casablanca), so plain string compares hold */
export function promisedOf(due: string | null, stage: OrderStage, today: string): Promised {
  if (!due) return "none";
  const done = stage === "delivered" || stage === "cancelled";
  if (due < today) return done ? "past" : "overdue";
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 is Sunday
  const sunday = addDays(today, (7 - dow) % 7);
  if (due <= sunday) return "week";
  if (due <= addDays(sunday, 7)) return "next";
  return "later";
}

export function toItem(r: ListRow, today: string): OrderItem {
  if (r.kind === "atelier") {
    const o = r.row;
    const stage: OrderStage = o.status === "cancelled" ? "cancelled" : o.status === "delivered" || o.status === "done" ? "delivered" : "open";
    const leftC = stage === "cancelled" ? 0 : Math.max(0, o.left_c);
    return {
      id: o.id, number: r.number, href: r.href, source: "atelier", createdAt: r.created_at,
      client: o.client_name, clientKey: clientKey(o.client_name, o.client_phone), phone: o.client_phone, city: null,
      stage,
      // money with the courier is not in the till yet
      pay: stage === "cancelled" ? null : leftC > 0 || o.held_c > 0 ? "due" : "paid",
      leftC, due: o.due_on, promised: promisedOf(o.due_on, stage, today),
      plannable: o.status === "ready", row: r,
    };
  }
  const o = r.row;
  const stage: OrderStage = o.status === "new" ? "confirm" : o.status === "delivered" ? "delivered" : o.status === "cancelled" ? "cancelled" : "open";
  const leftC = Math.round((webLeft(o) ?? 0) * 100);
  return {
    id: r.number, number: r.number, href: r.href, source: "site", createdAt: r.created_at,
    client: o.customer_name, clientKey: clientKey(o.customer_name, o.phone), phone: o.phone, city: o.city || null,
    stage, pay: stage === "cancelled" ? null : leftC > 0 ? "due" : "paid",
    leftC, due: null, promised: "none", plannable: false, row: r,
  };
}

function matches(i: OrderItem, q: string): boolean {
  const s = plain(q.trim());
  if (!s) return true;
  if ([i.number, i.client, i.city ?? ""].some((v) => plain(v).includes(s))) return true;
  // a phone typed any way: 0661 23 45, +212661…; at least four digits, or "0001" would match every phone
  const digits = /^[\d\s+.-]+$/.test(s) ? s.replace(/\D/g, "").replace(/^0+/, "") : "";
  return digits.length >= 4 && (i.phone ?? "").replace(/\D/g, "").includes(digits);
}

const FACT: Record<string, (i: OrderItem) => string | null> = {
  stage: (i) => i.stage,
  source: (i) => i.source,
  pay: (i) => i.pay,
  promised: (i) => i.promised,
  client: (i) => i.clientKey,
};

/** filtered and sorted; ties fall back to newest first, then the id, so the order never shuffles */
export function selectOrders(items: readonly OrderItem[], query: ViewQuery): OrderItem[] {
  const out = items.filter((i) => matches(i, query.q) && Object.entries(query.f).every(([k, vs]) => !FACT[k] || vs.includes(FACT[k](i) ?? "")));
  const { key, dir } = query.sort;
  const sign = dir === "asc" ? 1 : -1;
  const newest = (a: OrderItem, b: OrderItem) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? -1 : 1);
  return out.sort((a, b) => {
    if (key === "left" && a.leftC !== b.leftC) return sign * (a.leftC - b.leftC);
    if (key === "due" && a.due !== b.due) {
      // an order with no date sits at the end whichever way
      if (!a.due) return 1;
      if (!b.due) return -1;
      return sign * (a.due < b.due ? -1 : 1);
    }
    if (key === "created") return sign === -1 ? newest(a, b) : -newest(a, b);
    return newest(a, b);
  });
}

export type OrderSection = { key: string; label: string | null; rows: OrderItem[]; leftC: number };

const ORDER: Record<string, readonly string[]> = { stage: ORDER_STAGES, source: ORDER_SOURCES, promised: PROMISED };

/**
 * Sections in the field's own order (stages, then sources, then promised weeks); clients in the
 * order they first appear, so the sort chosen also orders the clients. Empty sections are left out.
 * `label` is the client's name for a client section, null otherwise (the page names the value).
 */
export function groupOrders(items: readonly OrderItem[], group: string | null): OrderSection[] {
  const fact = group ? FACT[group] : undefined;
  if (!fact) return [{ key: "all", label: null, rows: [...items], leftC: items.reduce((n, i) => n + i.leftC, 0) }];
  const by = new Map<string, OrderSection>();
  for (const i of items) {
    const k = fact(i) ?? "none";
    const s = by.get(k) ?? { key: k, label: group === "client" ? i.client : null, rows: [], leftC: 0 };
    s.rows.push(i);
    s.leftC += i.leftC;
    by.set(k, s);
  }
  const order = ORDER[group!];
  const sections = [...by.values()];
  return order ? sections.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)) : sections;
}

/** the line above the list: how many, how much is left to collect, how many are late */
export function orderTotals(items: readonly OrderItem[]) {
  return {
    count: items.length,
    leftC: items.reduce((n, i) => n + i.leftC, 0),
    overdue: items.filter((i) => i.promised === "overdue").length,
  };
}

/**
 * Links from before the views (`?stage=`, `?tab=`, `?source=`) live on in chats and bookmarks.
 * They become the same filters; the old default stage ("En cours") is kept when only a source was
 * given. Returns the new query string, or null when the address is already in the new form.
 */
export function legacyOrdersQuery(sp: Record<string, string | string[] | undefined>): string | null {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const stage = one("stage") ?? one("tab");
  const source = one("source");
  if (stage === undefined && source === undefined) return null;
  const f: Record<string, string[]> = {};
  if (stage === "unpaid") f.pay = ["due"];
  else f.stage = [(ORDER_STAGES as readonly string[]).includes(stage ?? "") ? stage! : "open"];
  if (source === "atelier" || source === "site") f.source = [source];
  const base = { view: "list" as const, q: (one("q") ?? "").trim().slice(0, 100), f, sort: ordersView.defaultSort, group: ordersView.defaults.group };
  return writeView(ordersView, base);
}
