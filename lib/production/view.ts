// The workshop list as a view (CON-173, ADR 0007): filter, search, sort and group in the address,
// worked out here on plain rows so the page only reads and draws. Same shape as lib/orders/view.ts,
// whose promised weeks it shares, so "cette semaine" means one thing in both lists.

import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { defineView, type ViewQuery, writeView } from "@/lib/admin/views/query";
import { hits, plain } from "@/lib/admin/views/search";
import { PROMISED, type Promised, promisedOf } from "@/lib/orders/view";
import type { CategoryId, ConfigType } from "@/lib/shop/catalog";
import { BOARD } from "./steps";

export type Stage = (typeof BOARD)[number]["status"];
export const STAGES = BOARD.map((c) => c.status) as [Stage, ...Stage[]];
/** the stage's words and where it goes next */
export const stageOf = (s: Stage) => BOARD.find((c) => c.status === s)!;

/** what a piece is, in the studio's own kinds; `other` is a line nothing says more about */
export const KINDS = ["mirror", "neon", "wood", "wallpaper", "art", "other"] as const satisfies readonly (ConfigType | "other")[];
export type Kind = (typeof KINDS)[number];
/** French; the page shows them through `t(…)` */
export const PIECE_LABEL: Record<Kind, string> = {
  mirror: fr("Miroir"), neon: fr("Néon LED"), wood: fr("Habillage bois"), wallpaper: fr("Papier peint"), art: fr("Tableau"), other: fr("Autre"),
};
export const PROMISED_LABEL: Record<Promised, string> = {
  overdue: fr("En retard"), week: fr("Cette semaine"), next: fr("Semaine prochaine"), later: fr("Plus tard"), past: fr("Date passée"), none: fr("Sans date"),
};

/** orders moved on together, at most: each one sends its client an e-mail */
export const MOVE_MAX = 50;

export const productionView = defineView({
  layouts: ["list"],
  filters: { stage: z.enum(STAGES), promised: z.enum(PROMISED), kind: z.enum(KINDS) },
  sorts: ["due", "created"],
  groups: ["stage", "promised"],
  defaults: { view: "list", sort: "due", group: "stage" },
});

/** what an order's line says about the piece: the studio's design, the shop's, or only its words */
export type PieceLine = { order_id: string; label: string; shape: string | null; spec_kind: string | null; query: string | null; config_type: string | null; slug: string | null };

const isKind = (v: string | null): v is Kind => !!v && (KINDS as readonly string[]).includes(v);
const BY_CATEGORY: Record<CategoryId, Kind | null> = { miroirs: "mirror", neons: "neon", bois: "wood", "papier-peint": "wallpaper", tableaux: "art", "sur-mesure": null };
/** for a line typed by hand; a mirror first: "miroir, cadre bois" is a mirror */
const WORDS: [RegExp, Kind][] = [
  [/\bmiroir|\bmirror/, "mirror"], [/\bneon/, "neon"], [/papier[ -]peint|\bwallpaper/, "wallpaper"],
  [/\btableau|\btoile\b|\bpainting/, "art"], [/\bbois\b|\btasseau|\bclaustra|\bmoucharabieh|\bwood/, "wood"],
];

/** `category` is the shop category of a product, by its slug */
export function kindOf(l: PieceLine, category: (slug: string) => string | undefined): Kind {
  if (isKind(l.config_type)) return l.config_type;
  if (isKind(l.spec_kind)) return l.spec_kind;
  const type = l.query ? new URLSearchParams(l.query.replace(/^\?/, "")).get("type") : null;
  if (isKind(type)) return type;
  // the studio's default piece is a mirror, and only a mirror has a shape
  if (l.shape) return "mirror";
  const cat = l.slug ? category(l.slug) : undefined;
  const known = cat && Object.hasOwn(BY_CATEGORY, cat) ? BY_CATEGORY[cat as CategoryId] : null;
  if (known) return known;
  const words = plain(l.label);
  return WORDS.find(([re]) => re.test(words))?.[1] ?? "other";
}

/** a row of `production_board` */
export type BoardRow = {
  id: string; number: string; status: Stage; due_on: string | null; created_at: string; version: number;
  client_name: string; steps_n: number | null; done_n: number | null; items_n: number | null;
};

export type WorkItem = {
  id: string;
  number: string;
  client: string;
  stage: Stage;
  due: string | null;
  promised: Promised;
  createdAt: string;
  version: number;
  stepsN: number;
  doneN: number;
  itemsN: number;
  /** every kind of piece in the order, once, in KINDS order */
  kinds: Kind[];
};

export function toWork(o: BoardRow, kinds: Iterable<Kind>, today: string): WorkItem {
  const set = new Set(kinds);
  return {
    id: o.id, number: o.number, client: o.client_name, stage: o.status, due: o.due_on,
    // a ready order is made: its old date is past, not late (as `isLate` says)
    promised: promisedOf(o.due_on, o.status === "ready" ? "delivered" : "open", today),
    createdAt: o.created_at, version: o.version, stepsN: o.steps_n ?? 0, doneN: o.done_n ?? 0, itemsN: o.items_n ?? 0,
    kinds: set.size ? KINDS.filter((k) => set.has(k)) : ["other"],
  };
}

const FACT: Record<string, (i: WorkItem) => readonly string[]> = {
  stage: (i) => [i.stage],
  promised: (i) => [i.promised],
  // an order with a mirror and a neon is found under both
  kind: (i) => i.kinds,
};

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** filtered and sorted; an order with no date sits at the end whichever way, ties go oldest first */
export function selectWork(items: readonly WorkItem[], query: ViewQuery): WorkItem[] {
  const { key, dir } = query.sort;
  const sign = dir === "asc" ? 1 : -1;
  return items
    .filter((i) => hits(query.q, [i.number, i.client]) && Object.entries(query.f).every(([k, vs]) => !FACT[k] || FACT[k](i).some((v) => vs.includes(v))))
    .sort((a, b) => {
      if (key === "created") return sign * cmp(a.createdAt, b.createdAt) || cmp(a.id, b.id);
      if (a.due !== b.due) return !a.due ? 1 : !b.due ? -1 : sign * cmp(a.due, b.due);
      return cmp(a.createdAt, b.createdAt) || cmp(a.id, b.id);
    });
}

export type WorkSection = { key: string; rows: WorkItem[]; late: number };
const lateIn = (rows: readonly WorkItem[]) => rows.filter((i) => i.promised === "overdue").length;

/** sections in the board's order, or the weeks'; empty ones are left out */
export function groupWork(items: readonly WorkItem[], group: string | null): WorkSection[] {
  if (group !== "stage" && group !== "promised") return [{ key: "all", rows: [...items], late: lateIn(items) }];
  const order: readonly string[] = group === "stage" ? STAGES : PROMISED;
  return order
    .map((key) => items.filter((i) => i[group] === key))
    .map((rows, n) => ({ key: order[n], rows, late: lateIn(rows) }))
    .filter((s) => s.rows.length > 0);
}

export const workTotals = (items: readonly WorkItem[]) => ({ count: items.length, late: lateIn(items) });

/**
 * The board's chips before the views: `?col=` a stage, or `late` (its `after` cursor is dropped: the
 * list is no longer cut into pages). Returns the new query string, or null when there is no `col`.
 */
export function legacyProductionQuery(sp: Record<string, string | string[] | undefined>): string | null {
  const col = sp.col;
  if (typeof col !== "string") return null;
  const f: Record<string, string[]> = {};
  if (col === "late") f.promised = ["overdue"];
  else if ((STAGES as readonly string[]).includes(col)) f.stage = [col];
  return writeView(productionView, { view: "list", q: "", f, sort: productionView.defaultSort, group: productionView.defaults.group });
}
