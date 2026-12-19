// The Inbox as a view (CON-175, ADR 0007): its five sources in one list, filtered, searched, sorted
// and grouped from the address. `lib/admin/inbox.ts` says which status is in which state; the page
// (`app/admin/(app)/requests/load.ts`) reads the rows. Pure, so it is tested.

import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { INBOX_KINDS, type InboxItem, type InboxKind, type InboxState, sortInbox } from "@/lib/admin/inbox";
import { hits } from "@/lib/admin/views/search";
import { defineView, type ViewQuery, writeView } from "@/lib/admin/views/query";
import { SOURCE, STATUS, type Source } from "./labels";

/** spam is a state of its own, and shows only when asked for, so junk never fills the list */
export const VIEW_STATES = ["todo", "doing", "done", "spam"] as const satisfies readonly (InboxState | "spam")[];
export type ViewState = (typeof VIEW_STATES)[number];

const SOURCES = ["configurator", "contact", "pro", "whatsapp", "phone", "showroom", "other"] as const satisfies readonly Source[];
/** where it came from: the ways a request arrives (the last three written down by the team), then the website's other sources */
export const CHANNELS = [...SOURCES, "lead", "shop", "review", "sav"] as const;
export type Channel = (typeof CHANNELS)[number];

/** a request's exact status, and who follows it: set by links (Today, old bookmarks), not in the menu */
export const REQUEST_STATUSES = ["new", "waiting", "quoted", "won", "lost"] as const;
export const FOLLOWERS = ["me", "none"] as const;

export const INBOX_LABEL = {
  fields: { state: fr("État"), channel: fr("Canal"), status: fr("Demande"), who: fr("Suivi par") },
  state: { todo: fr("À traiter"), doing: fr("En cours"), done: fr("Terminé"), spam: fr("Indésirables") } satisfies Record<ViewState, string>,
  channel: { ...SOURCE, lead: fr("Messages boutique"), shop: fr("Commandes web"), review: fr("Avis"), sav: fr("SAV") } satisfies Record<Channel, string>,
  status: STATUS,
  who: { me: fr("Moi"), none: fr("Personne") } satisfies Record<(typeof FOLLOWERS)[number], string>,
};

export const inboxView = defineView({
  layouts: ["list"],
  filters: { state: z.enum(VIEW_STATES), channel: z.enum(CHANNELS), status: z.enum(REQUEST_STATUSES), who: z.enum(FOLLOWERS) },
  // "wait" is the order from before the views: late first, the longest-waiting on top
  sorts: ["at", "wait"],
  groups: ["state", "channel"],
  defaults: { view: "list", sort: "-at", group: "state" },
});

export type InboxRow = InboxItem & {
  state: ViewState;
  channel: Channel;
  /** who follows a request; null for the other kinds */
  follower: "me" | "none" | "other" | null;
};
/** with what the search reads; the page drops `text` before it sends the rows to the browser */
export type InboxEntry = InboxRow & { text: (string | null)[] };

const FACT: Record<string, (i: InboxRow) => string | null> = {
  state: (i) => i.state,
  channel: (i) => i.channel,
  status: (i) => (i.kind === "request" ? i.status : null),
  who: (i) => i.follower,
};

export function selectInbox<T extends InboxEntry>(items: readonly T[], query: ViewQuery): T[] {
  const out = items.filter(
    (i) =>
      (i.state !== "spam" || !!query.f.state?.includes("spam")) &&
      hits(query.q, i.text, i.phone) &&
      Object.entries(query.f).every(([k, vs]) => !FACT[k] || vs.includes(FACT[k](i) ?? "")),
  );
  const { key, dir } = query.sort;
  const ordered = key === "wait" ? sortInbox(out) : out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.key.localeCompare(b.key));
  return dir === "desc" ? ordered : ordered.reverse();
}

export type InboxSection<T> = { key: string; rows: T[]; late: number };

/** states and channels in their own order, empty ones left out */
export function groupInbox<T extends InboxRow>(items: readonly T[], group: string | null): InboxSection<T>[] {
  const section = (key: string, rows: T[]) => ({ key, rows, late: rows.filter((i) => i.late).length });
  const keys: readonly string[] | null = group === "state" ? VIEW_STATES : group === "channel" ? CHANNELS : null;
  if (!keys) return [section("all", [...items])];
  return keys.map((k) => section(k, items.filter((i) => FACT[group!](i) === k))).filter((s) => s.rows.length > 0);
}

/** the line under the title: everything that waits on the team, whatever the filters */
export function inboxTotals(items: readonly InboxRow[]) {
  return {
    todo: items.filter((i) => i.state === "todo").length,
    unanswered: items.filter((i) => i.kind === "request" && i.status === "new").length,
  };
}

/**
 * Links from before the view, and from the older request tabs: `?tab=todo|doing|all`, `?tab=spam` or
 * any request status, `?kind=`, `?source=`, `?who=`, `?page=`. They become the filters that show the
 * same rows: no tab was "À traiter", and a search looked through every tab. Returns the new query
 * string, or null when the address is already in the new form.
 */
export function legacyInboxQuery(sp: Record<string, string | string[] | undefined>): string | null {
  if (["tab", "kind", "source", "who", "page"].every((k) => sp[k] === undefined)) return null;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "";
  const has = <V extends string>(list: readonly V[], v: string): v is V => (list as readonly string[]).includes(v);
  const tab = one("tab");
  const q = one("q").trim();
  const f: Record<string, string[]> = {};

  // a request tab showed requests only, whatever `kind` said
  const requestTab = tab === "spam" || has(REQUEST_STATUSES, tab);
  const rawKind = one("kind");
  const kind: InboxKind | null = requestTab ? "request" : has(INBOX_KINDS, rawKind) ? rawKind : null;

  if (tab === "spam") f.state = ["spam"];
  else if (has(REQUEST_STATUSES, tab)) f.status = [tab];
  else if (tab !== "all" && !q) f.state = [tab === "doing" ? "doing" : "todo"];

  if (kind && kind !== "request") f.channel = [kind];
  else {
    const source = one("source");
    const who = one("who");
    if (has(SOURCES, source)) f.channel = [source];
    if (has(FOLLOWERS, who)) f.who = [who];
    // "requests" alone is every request channel; a status, spam or who already means requests
    if (kind === "request" && !requestTab && !f.channel && !f.who) f.channel = [...SOURCES];
  }
  const { defaults, defaultSort } = inboxView;
  return writeView(inboxView, { view: defaults.view, q, f, sort: defaultSort, group: defaults.group });
}
