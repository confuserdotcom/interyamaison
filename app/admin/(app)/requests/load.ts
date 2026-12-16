import { fr } from "@/lib/admin/i18n/core";
import "server-only";
import { CASE_KIND, type CaseKind } from "@/lib/aftersales/labels";
import { type InboxItem, type InboxKind, type InboxQuery, INBOX_KINDS, isInboxLate, statusesFor } from "@/lib/admin/inbox";
import { SOURCE, STATUS, type Source, type Status, searchFilter } from "@/lib/requests/labels";
import { formatMAD } from "@/lib/money";
import { supabaseServer } from "@/lib/supabase/server";
import { photoRef } from "@/lib/uploads/photo";

// Reads the Inbox's five sources (CON-41) and turns their rows into InboxItems. Each source is
// read on its own, in parallel, at most LIMIT rows: an atelier's inbox never holds more, and the
// pure functions in lib/admin/inbox.ts then sort and page the merged list.

const LIMIT = 300;
type Sb = Awaited<ReturnType<typeof supabaseServer>>;

export const LEAD_KIND: Record<string, string> = {
  photo: fr("Photo à chiffrer"), contact: fr("Message boutique"), abandoned: fr("Panier abandonné"), assistant: fr("Conseiller en ligne"),
};

/** a search term that cannot change a PostgREST filter's meaning */
const clean = (q: string) => q.replace(/[,()*%\\:"]/g, " ").trim().replace(/\s+/g, " ").slice(0, 60);
const like = (cols: string[], s: string) => cols.map((c) => `${c}.ilike.*${s}*`).join(",");

export type LeadExtra = { kind: string; upload: string | null; ai: string | null; handled: boolean };

async function requests(sb: Sb, q: InboxQuery, me: string, now: Date): Promise<InboxItem[]> {
  let list = sb.from("request_list")
    .select("id, number, status, source, topic, city, created_at, first_reply_at, duplicate, client_name, client_phone, assigned_to")
    .order("created_at", { ascending: false }).limit(LIMIT);
  const filter = searchFilter(q.q);
  // a search looks through everything, whatever the tab (spam stays out unless asked for)
  if (filter) list = list.or(filter).in("status", q.status ? [q.status as Status] : (statusesFor("request", "all") as Status[]));
  else list = list.in("status", statusesFor("request", q.tab, q.status) as Status[]);
  if (q.source) list = list.eq("source", q.source);
  if (q.who === "me") list = list.eq("assigned_to", me);
  if (q.who === "none") list = list.is("assigned_to", null);
  const { data, error } = await list;
  if (error) throw error;
  return (data ?? []).map((r) => {
    const tags: InboxItem["tags"] = [{ label: SOURCE[r.source as Source], tone: r.source === "configurator" ? "brass" : undefined }];
    if (r.status !== "new") tags.push({ label: STATUS[r.status as Status] });
    if (r.duplicate) tags.push({ label: fr("Doublon possible"), tone: "bad" });
    return {
      key: `request:${r.id}`, kind: "request", ref: r.number!, who: r.client_name ?? fr("Sans nom"), phone: r.client_phone,
      summary: [r.topic, r.city].filter(Boolean).join(" · ") || null, at: r.created_at!, status: r.status!,
      late: isInboxLate("request", r.status!, r.created_at!, !!r.first_reply_at, now), href: `/admin/requests/${r.number}`, tags,
    } satisfies InboxItem;
  });
}

async function leads(sb: Sb, q: InboxQuery, now: Date): Promise<(InboxItem & { lead: LeadExtra })[]> {
  const st = statusesFor("lead", q.q ? "all" : q.tab);
  if (!st.length) return [];
  let list = sb.from("leads").select("id, created_at, kind, name, phone, message, upload, analysis, handled")
    .order("created_at", { ascending: false }).limit(LIMIT);
  if (st.length === 1) list = list.eq("handled", st[0] === "handled");
  const s = clean(q.q);
  if (s) list = list.or(like(["name", "phone", "message"], s));
  const { data, error } = await list;
  if (error) throw error;
  return (data ?? []).map((l) => {
    const status = l.handled ? "handled" : "open";
    const a = l.analysis as { summary_fr?: string } | null;
    return {
      key: `lead:${l.id}`, kind: "lead", ref: null, who: l.name ?? fr("Sans nom"), phone: l.phone,
      summary: l.message ?? null, at: l.created_at, status, late: isInboxLate("lead", status, l.created_at, false, now),
      href: "", tags: [{ label: LEAD_KIND[l.kind] ?? l.kind }],
      lead: { kind: l.kind, upload: photoRef(l.upload), ai: a?.summary_fr ?? null, handled: l.handled },
    };
  });
}

async function shop(sb: Sb, q: InboxQuery, now: Date): Promise<InboxItem[]> {
  const st = statusesFor("shop", q.q ? "all" : q.tab);
  if (!st.length) return [];
  let list = sb.from("shop_orders").select("ref, created_at, status, customer_name, phone, city, total_c, has_estimate")
    .in("status", st as ("new" | "confirmed")[]).order("created_at", { ascending: false }).limit(LIMIT);
  const s = clean(q.q);
  if (s) list = list.or(like(["ref", "customer_name", "phone"], s));
  const { data, error } = await list;
  if (error) throw error;
  return data.map((o) => ({
    key: `shop:${o.ref}`, kind: "shop", ref: o.ref, who: o.customer_name, phone: o.phone,
    summary: [formatMAD(o.total_c), o.city].filter(Boolean).join(" · "), at: o.created_at, status: o.status,
    late: isInboxLate("shop", o.status, o.created_at, false, now), href: `/admin/commandes/${o.ref}`,
    tags: [{ label: o.status === "new" ? fr("À confirmer") : fr("Confirmée"), tone: o.status === "new" ? "brass" : undefined }, ...(o.has_estimate ? [{ label: fr("Prix estimé") }] : [])],
  }));
}

async function reviews(sb: Sb, q: InboxQuery): Promise<InboxItem[]> {
  const st = statusesFor("review", q.q ? "all" : q.tab);
  if (!st.length) return [];
  let list = sb.from("reviews").select("id, stars, text, author, status, created_at, clients(name, phone)")
    .in("status", st as ("new" | "approved" | "hidden")[]).order("created_at", { ascending: false }).limit(LIMIT);
  const s = clean(q.q);
  if (s) list = list.or(like(["author", "text"], s));
  const { data, error } = await list;
  if (error) throw error;
  return data.map((r) => ({
    key: `review:${r.id}`, kind: "review", ref: null, who: r.clients?.name ?? r.author ?? "Client", phone: r.clients?.phone ?? null,
    summary: r.text ? r.text.slice(0, 140) : null, at: r.created_at, status: r.status, late: false,
    href: r.status === "new" ? "/admin/reviews" : `/admin/reviews?tab=${r.status}`,
    tags: [{ label: `${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)}`, tone: r.stars <= 2 ? "bad" : undefined }],
  }));
}

async function sav(sb: Sb, q: InboxQuery, now: Date): Promise<InboxItem[]> {
  const st = statusesFor("sav", q.q ? "all" : q.tab);
  if (!st.length) return [];
  let list = sb.from("aftersales_cases").select("number, kind, status, created_at, orders(number, clients(name, phone))")
    .in("status", st as ("open" | "in_progress" | "resolved")[]).order("created_at", { ascending: false }).limit(LIMIT);
  const s = clean(q.q);
  if (s) list = list.ilike("number", `*${s}*`);
  const { data, error } = await list;
  if (error) throw error;
  return data.map((c) => ({
    key: `sav:${c.number}`, kind: "sav", ref: c.number, who: c.orders?.clients?.name ?? "Client", phone: c.orders?.clients?.phone ?? null,
    summary: [CASE_KIND[c.kind as CaseKind], c.orders?.number].filter(Boolean).join(" · "), at: c.created_at, status: c.status,
    late: isInboxLate("sav", c.status, c.created_at, false, now), href: `/admin/sav/${c.number}`,
    tags: c.status === "in_progress" ? [{ label: fr("En cours") }]
 : [],
  }));
}

/** the kinds this view reads: one when chosen; only requests when a request-only filter is set */
export function kindsFor(q: InboxQuery): InboxKind[] {
  if (q.kind) return [q.kind];
  if (q.source || q.who || q.status) return ["request"];
  return INBOX_KINDS;
}

export async function loadInbox(q: InboxQuery, me: string, now: Date) {
  const sb = await supabaseServer();
  const kinds = new Set(kindsFor(q));
  const read: Record<InboxKind, () => Promise<InboxItem[]>> = {
    request: () => requests(sb, q, me, now), lead: () => leads(sb, q, now), shop: () => shop(sb, q, now),
    review: () => reviews(sb, q), sav: () => sav(sb, q, now),
  };
  const lists = await Promise.all(INBOX_KINDS.filter((k) => kinds.has(k)).map((k) => read[k]()));
  return lists.flat();
}

/** how many wait in À traiter and En cours, per kind; the tabs and the chips show them */
export async function countInbox(): Promise<{ byKind: Record<InboxKind, { todo: number; doing: number }>; unanswered: number }> {
  const sb = await supabaseServer();
  const head = { count: "exact" as const, head: true };
  const n = (r: { count: number | null }) => r.count ?? 0;
  const [rNew, rTodo, rDoing, lTodo, sTodo, sDoing, vTodo, cTodo, cDoing] = await Promise.all([
    sb.from("requests").select("id", head).eq("status", "new"),
    sb.from("requests").select("id", head).in("status", ["new", "waiting"]),
    sb.from("requests").select("id", head).eq("status", "quoted"),
    sb.from("leads").select("id", head).eq("handled", false),
    sb.from("shop_orders").select("ref", head).eq("status", "new"),
    sb.from("shop_orders").select("ref", head).eq("status", "confirmed"),
    sb.from("reviews").select("id", head).eq("status", "new"),
    sb.from("aftersales_cases").select("id", head).eq("status", "open"),
    sb.from("aftersales_cases").select("id", head).eq("status", "in_progress"),
  ]);
  const byKind = {
    request: { todo: n(rTodo), doing: n(rDoing) },
    lead: { todo: n(lTodo), doing: 0 },
    shop: { todo: n(sTodo), doing: n(sDoing) },
    review: { todo: n(vTodo), doing: 0 },
    sav: { todo: n(cTodo), doing: n(cDoing) },
  };
  return { byKind, unanswered: n(rNew) };
}
