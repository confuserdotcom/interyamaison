// The Quotes list as a view (CON-174, ADR 0007): filter, search, sort and group in the address,
// worked out here on plain rows so the page only reads and draws. Pure: every rule has a test.

import { z } from "zod";
import { defineView, type ViewQuery, writeView } from "@/lib/admin/views/query";
import type { QuoteStatus } from "./labels";

/**
 * Where a quote stands, in the order the list shows them. "Expired" is not stored: it is a sent
 * quote past its "valid until" day, which the list always marked. "Replaced" is a quote that was
 * superseded: redone as a new version, or left behind when another one was accepted.
 */
export const QUOTE_STATES = ["draft", "sent", "expired", "accepted", "refused", "replaced"] as const;
export type QuoteState = (typeof QUOTE_STATES)[number];

const STATE_OF: Record<QuoteStatus, QuoteState> = { draft: "draft", sent: "sent", accepted: "accepted", declined: "refused", superseded: "replaced" };
/** still with the atelier or the client: the old "En cours" tab */
const OPEN: readonly QuoteState[] = ["draft", "sent", "expired"];

export const quotesView = defineView({
  layouts: ["list"],
  // client is the client's id
  filters: { state: z.enum(QUOTE_STATES), client: z.guid() },
  sorts: ["created", "total"],
  groups: ["state", "client"],
  defaults: { view: "list", sort: "-created", group: "state" },
});

/** one row of `quote_list`, amounts in centimes */
export type QuoteRow = {
  id: string;
  number: string;
  status: QuoteStatus;
  total_c: number;
  valid_until: string | null;
  sent_at: string | null;
  created_at: string;
  client_id: string;
  client_name: string;
  client_phone: string | null;
  client_email: string | null;
};

export type QuoteItem = {
  id: string;
  number: string;
  state: QuoteState;
  totalC: number;
  validUntil: string | null;
  createdAt: string;
  /** what its age is counted from: sent, or made when it was not sent yet */
  since: string;
  clientId: string;
  client: string;
  phone: string | null;
  email: string | null;
};

/** `today` and `valid_until` are local days (YYYY-MM-DD, Africa/Casablanca), so plain string compares hold */
export function toQuoteItem(r: QuoteRow, today: string): QuoteItem {
  const state = STATE_OF[r.status];
  return {
    id: r.id,
    number: r.number,
    state: state === "sent" && r.valid_until && r.valid_until < today ? "expired" : state,
    totalC: r.total_c,
    validUntil: r.valid_until,
    createdAt: r.created_at,
    since: r.sent_at ?? r.created_at,
    clientId: r.client_id,
    client: r.client_name,
    phone: r.client_phone,
    email: r.client_email,
  };
}

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function matches(i: QuoteItem, q: string): boolean {
  const s = plain(q.trim());
  if (!s) return true;
  if ([i.number, i.client, i.email ?? ""].some((v) => plain(v).includes(s))) return true;
  // a phone typed any way: 0661 23 45, +212661…; "0002" (a quote's number) must not match every phone
  const digits = /^[\d\s+.-]+$/.test(s) ? s.replace(/\D/g, "").replace(/^0+/, "") : "";
  return digits.length >= 4 && (i.phone ?? "").replace(/\D/g, "").includes(digits);
}

const FACT: Record<string, (i: QuoteItem) => string> = { state: (i) => i.state, client: (i) => i.clientId };

/** filtered and sorted; ties fall back to the newest, then the number, so the order never shuffles */
export function selectQuotes(items: readonly QuoteItem[], query: ViewQuery): QuoteItem[] {
  const out = items.filter((i) => matches(i, query.q) && Object.entries(query.f).every(([k, vs]) => !FACT[k] || vs.includes(FACT[k](i))));
  const sign = query.sort.dir === "asc" ? 1 : -1;
  const at = (i: QuoteItem) => `${i.createdAt} ${i.number}`;
  const older = (a: QuoteItem, b: QuoteItem) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0);
  return out.sort((a, b) => (query.sort.key === "total" ? sign * (a.totalC - b.totalC) || -older(a, b) : sign * older(a, b)));
}

export type QuoteSection = { key: string; label: string | null; rows: QuoteItem[]; totalC: number };

/**
 * States in their own order; clients in the order they first appear, so the sort chosen orders them
 * too. `label` is the client's name for a client section, null otherwise. A replaced quote counts
 * in the total of its own section only: beside the version that replaced it, one job would count twice.
 */
export function groupQuotes(items: readonly QuoteItem[], group: string | null): QuoteSection[] {
  const fact = group ? FACT[group] : undefined;
  const by = new Map<string, QuoteSection>();
  for (const i of items) {
    const key = fact ? fact(i) : "all";
    const s = by.get(key) ?? { key, label: group === "client" ? i.client : null, rows: [], totalC: 0 };
    s.rows.push(i);
    if (group === "state" || i.state !== "replaced") s.totalC += i.totalC;
    by.set(key, s);
  }
  const sections = [...by.values()];
  const rank = (s: QuoteSection) => QUOTE_STATES.indexOf(s.key as QuoteState);
  return group === "state" ? sections.sort((a, b) => rank(a) - rank(b)) : sections;
}

/** the line above the list: how many, and how many still wait for the atelier or the client */
export const quoteTotals = (items: readonly QuoteItem[]) => ({ count: items.length, open: items.filter((i) => OPEN.includes(i.state)).length });

/**
 * Links from before the views: `?tab=open|accepted|closed` becomes the states that tab held. `?page=`
 * alone was a later page of the open tab. A search looked through every tab, so with `?q=` only the
 * search is kept. Returns the new query string, or null when the address is already in the new form.
 */
export function legacyQuotesQuery(sp: Record<string, string | string[] | undefined>): string | null {
  if (sp.tab === undefined && sp.page === undefined) return null;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const state: QuoteState[] = sp.tab === "accepted" ? ["accepted"] : sp.tab === "closed" ? ["refused", "replaced"] : [...OPEN];
  return writeView(quotesView, { view: "list", q, f: q ? {} : { state }, sort: quotesView.defaultSort, group: quotesView.defaults.group });
}
