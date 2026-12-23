// The Deliveries list as a view (CON-173, ADR 0007): filter, search, sort and group in the address,
// worked out here on plain rows so the page only reads and draws. Same shape as lib/orders/view.ts.
//
// A row is a delivery, or a ready order with no delivery yet (`state: "ready"`): what is left to
// plan sits in the same list as what is planned. Pure on purpose: every rule below has a test.

import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { dayKey } from "@/lib/admin/time";
import { defineView, type ViewQuery, writeView } from "@/lib/admin/views/query";
import { hits, slugKey } from "@/lib/admin/views/search";
import { clientKey } from "@/lib/orders/view";
import { type DayGroup, type DeliveryStatus, type Mode, MODES, type Slot, SLOTS, dayGroup, isSlot } from "./plan";

/** a delivery's state, after `ready`: an order waiting for someone to plan its delivery */
export const DELIVERY_STATES = ["ready", "planned", "out", "delivered"] as const;
export type DeliveryState = (typeof DELIVERY_STATES)[number];
/** the days people filter on: a delivery still to make, against today */
export const DAYS = ["late", "today", "tomorrow", "week", "later", "undated"] as const;
/**
 * The sections when grouped by day, in reading order: what is late, what leaves today, what
 * nobody planned yet, then the rest. A parcel the courier holds and a finished delivery have no
 * day left to plan, so each keeps a section of its own.
 */
export const AGENDA = ["late", "today", "ready", "tomorrow", "week", "later", "undated", "courier", "done"] as const satisfies readonly (DayGroup | "ready" | "done")[];
export type Agenda = (typeof AGENDA)[number];

/** French; the page shows them through `t(…)` */
export const AGENDA_LABEL: Record<Agenda, string> = {
  late: fr("En retard"), today: fr("Aujourd'hui"), ready: fr("Prêtes, à livrer"), tomorrow: fr("Demain"), week: fr("Cette semaine"),
  later: fr("Plus tard"), undated: fr("Date à fixer"), courier: fr("Chez le coursier"), done: fr("Livrées ces 7 jours"),
};
export const STATE_LABEL: Record<DeliveryState, string> = {
  ready: fr("Prêtes, à livrer"), planned: fr("Prévues"), out: fr("En route"), delivered: fr("Livrées ces 7 jours"),
};

/** `z-` and a city typed by hand, or no city */
const ZONE_KEY = /^(z-[\p{L}\p{N}-]{1,58}|none)$/u;
/** `d-` and a team member's id, `c-` and a courier typed by hand, or nobody yet */
const WHO_KEY = /^(d-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|c-[\p{L}\p{N}-]{1,58}|none)$/u;
/** what `clientKey` in lib/orders/view.ts makes */
const CLIENT_KEY = /^(p-\d{6,15}|n-[a-z0-9-]{1,58}|none)$/;

export const deliveriesView = defineView({
  layouts: ["list"],
  filters: {
    state: z.enum(DELIVERY_STATES),
    day: z.enum(DAYS),
    mode: z.enum(MODES),
    courier: z.string().regex(WHO_KEY),
    zone: z.string().regex(ZONE_KEY),
    client: z.string().regex(CLIENT_KEY),
  },
  sorts: ["day", "collect"],
  groups: ["day", "zone", "courier", "state", "client"],
  defaults: { view: "list", sort: "day", group: "day" },
});

/** a row of `delivery_list`, as the page reads it */
export type TripRow = {
  id: string; number: string; client_name: string; client_phone: string | null; mode: Mode; status: DeliveryStatus;
  planned_on: string | null; slot: string | null; city: string | null; client_city: string | null; driver_id: string | null;
  install: boolean; courier: string | null; tracking: string | null; tracking_url: string | null; cod_c: number; items_n: number | null;
  delivered_at: string | null; created_at: string;
};
/** a ready order with no delivery yet */
export type ReadyRow = { id: string; number: string; due_on: string | null; created_at: string; client_name: string; client_phone: string | null; client_city: string | null };

/** one line of the list, with the facts people filter, sort and group on */
export type DeliveryItem = {
  id: string;
  number: string;
  state: DeliveryState;
  agenda: Agenda;
  mode: Mode | null;
  client: string;
  clientKey: string;
  phone: string | null;
  zone: string | null;
  zoneKey: string;
  /** the driver's or the courier's name; null when nobody is chosen */
  who: string | null;
  whoKey: string;
  /** the day it leaves, or the day it arrived once delivered */
  day: string | null;
  slot: Slot | null;
  install: boolean;
  tracking: string | null;
  trackingUrl: string | null;
  itemsN: number;
  /** cash the courier still has to collect, in centimes: none once delivered */
  collectC: number;
  /** the promised day of an order not planned yet */
  dueOn: string | null;
  /** when it was made, or delivered: what breaks a tie */
  at: string;
};

const zoneOf = (city: string | null) => {
  const key = slugKey(city ?? "");
  return { zone: key ? city!.trim() : null, zoneKey: key ? `z-${key}` : "none" };
};

/** `driver` names a team member; someone who left still has their trips under their id */
export function fromTrip(d: TripRow, today: string, driver: (id: string) => string): DeliveryItem | null {
  if (d.status === "cancelled") return null;
  const courier = d.mode === "courier" ? slugKey(d.courier ?? "") : "";
  const done = d.status === "delivered";
  return {
    id: d.id, number: d.number, state: d.status, agenda: done ? "done" : dayGroup(d, today), mode: d.mode,
    client: d.client_name, clientKey: clientKey(d.client_name, d.client_phone), phone: d.client_phone,
    ...zoneOf(d.city ?? d.client_city),
    who: d.mode === "van" ? (d.driver_id ? driver(d.driver_id) : null) : d.courier,
    whoKey: d.mode === "van" ? (d.driver_id ? `d-${d.driver_id}` : "none") : courier ? `c-${courier}` : "none",
    day: done && d.delivered_at ? dayKey(d.delivered_at) : d.planned_on,
    slot: isSlot(d.slot) ? d.slot : null, install: d.install, tracking: d.tracking, trackingUrl: d.tracking_url, itemsN: d.items_n ?? 0,
    collectC: done ? 0 : Math.max(0, d.cod_c), dueOn: null, at: (done && d.delivered_at) || d.created_at,
  };
}

export function fromReady(o: ReadyRow): DeliveryItem {
  return {
    id: o.id, number: o.number, state: "ready", agenda: "ready", mode: null,
    client: o.client_name, clientKey: clientKey(o.client_name, o.client_phone), phone: o.client_phone, ...zoneOf(o.client_city),
    who: null, whoKey: "none", day: null, slot: null, install: false, tracking: null, trackingUrl: null, itemsN: 0,
    collectC: 0, dueOn: o.due_on, at: o.created_at,
  };
}

const FACT: Record<string, (i: DeliveryItem) => string | null> = {
  state: (i) => i.state,
  day: (i) => i.agenda,
  mode: (i) => i.mode,
  courier: (i) => i.whoKey,
  zone: (i) => i.zoneKey,
  client: (i) => i.clientKey,
};

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** a missing date goes after every date */
const lastIfNull = (a: string | null, b: string | null, sign = 1) => (a === b ? 0 : !a ? 1 : !b ? -1 : sign * cmp(a, b));
const slotRank = (s: Slot | null) => (s ? SLOTS.indexOf(s) : SLOTS.length);

/**
 * Filtered and sorted. Work to do always comes before what is delivered, whichever way the sort
 * goes; delivered rows read newest first. Within a day: morning, afternoon, evening, no time yet.
 */
export function selectDeliveries(items: readonly DeliveryItem[], query: ViewQuery): DeliveryItem[] {
  const { key, dir } = query.sort;
  const sign = dir === "asc" ? 1 : -1;
  return items
    .filter((i) => hits(query.q, [i.number, i.client, i.zone, i.tracking], i.phone) && Object.entries(query.f).every(([k, vs]) => !FACT[k] || vs.includes(FACT[k](i) ?? "")))
    .sort((a, b) => {
      const doneA = a.state === "delivered", doneB = b.state === "delivered";
      if (doneA !== doneB) return doneA ? 1 : -1;
      if (doneA) return cmp(b.at, a.at) || cmp(a.id, b.id);
      return (
        (key === "collect" && sign * (a.collectC - b.collectC)) ||
        lastIfNull(a.day, b.day, key === "day" ? sign : 1) ||
        slotRank(a.slot) - slotRank(b.slot) ||
        lastIfNull(a.dueOn, b.dueOn) ||
        cmp(a.at, b.at) ||
        cmp(a.id, b.id)
      );
    });
}

/** `label` is a city, a person or a client; null when the page names the value itself */
export type DeliverySection = { key: string; label: string | null; rows: DeliveryItem[]; collectC: number };

const ORDER: Record<string, readonly string[]> = { day: AGENDA, state: DELIVERY_STATES };
const NAME: Record<string, (i: DeliveryItem) => string | null> = { zone: (i) => i.zone, courier: (i) => i.who, client: (i) => i.client };
const collect = (rows: readonly DeliveryItem[]) => rows.reduce((n, i) => n + i.collectC, 0);

/**
 * Sections in the field's own order (days, states); cities, people and clients in the order they
 * first appear, so the sort chosen also orders them, with "none" last. Empty sections are left
 * out, but for `today` when asked: "nothing today" is an answer the team looks for.
 */
export function groupDeliveryItems(items: readonly DeliveryItem[], group: string | null, keepToday = false): DeliverySection[] {
  const fact = group ? FACT[group] : undefined;
  if (!fact) return [{ key: "all", label: null, rows: [...items], collectC: collect(items) }];
  const by = new Map<string, DeliveryItem[]>();
  if (group === "day" && keepToday) by.set("today", []);
  for (const i of items) {
    const k = fact(i) ?? "none";
    const rows = by.get(k);
    if (rows) rows.push(i);
    else by.set(k, [i]);
  }
  const order = ORDER[group!];
  const rank = (k: string) => (order ? order.indexOf(k) : k === "none" ? 1 : 0);
  return [...by]
    .map(([key, rows]) => ({ key, label: key === "none" || !rows[0] ? null : (NAME[group!]?.(rows[0]) ?? null), rows, collectC: collect(rows) }))
    .sort((a, b) => rank(a.key) - rank(b.key));
}

/** the line above the list. Every open delivery is in one count, or the line says there is none (CON-436) */
export function deliveryTotals(items: readonly DeliveryItem[]) {
  const n = (...a: Agenda[]) => items.filter((i) => a.includes(i.agenda)).length;
  return { today: n("today"), late: n("late"), coming: n("tomorrow", "week", "later"), undated: n("undated"), courier: n("courier"), ready: n("ready"), collectC: collect(items) };
}

/** every city, person or client of the rows once, by name, for the filter menu and its chips */
export function optionsOf(items: readonly DeliveryItem[], field: "zone" | "courier" | "client"): { value: string; label: string }[] {
  const seen = new Map<string, string>();
  for (const i of items) {
    const k = FACT[field](i), name = NAME[field](i);
    if (k && k !== "none" && name && !seen.has(k)) seen.set(k, name);
  }
  return [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "fr"));
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * The page's one filter before the views, `?qui=`: `van`, `courier`, a driver's id, or `c:` and a
 * courier's name. Returns the new query string, or null when the address has no `qui`.
 */
export function legacyDeliveriesQuery(sp: Record<string, string | string[] | undefined>): string | null {
  const qui = sp.qui;
  if (typeof qui !== "string") return null;
  const f: Record<string, string[]> = {};
  const name = qui.startsWith("c:") ? slugKey(qui.slice(2)) : "";
  if (qui === "van" || qui === "courier") f.mode = [qui];
  else if (UUID.test(qui)) f.courier = [`d-${qui.toLowerCase()}`];
  else if (name) f.courier = [`c-${name}`];
  return writeView(deliveriesView, { view: "list", q: "", f, sort: deliveriesView.defaultSort, group: deliveriesView.defaults.group });
}
