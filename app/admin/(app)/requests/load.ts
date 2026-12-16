import "server-only";
import { fr } from "@/lib/admin/i18n/core";
import { CASE_KIND, type CaseKind } from "@/lib/aftersales/labels";
import { type InboxItem, type InboxKind, isInboxLate, stateOf, statusesOf } from "@/lib/admin/inbox";
import { type ReadAll, readAll } from "@/lib/admin/paging/readAll";
import { SOURCE, STATUS, type Source, type Status } from "@/lib/requests/labels";
import type { Channel, InboxEntry } from "@/lib/requests/view";
import { formatMAD } from "@/lib/money";
import { supabaseServer } from "@/lib/supabase/server";
import { photoRef } from "@/lib/uploads/photo";

// Reads the Inbox's five sources (CON-41) and turns their rows into InboxEntries. Each source is
// read whole, in parallel, so the view's filters, search and section counts (lib/requests/view.ts)
// are right over the whole inbox and not only a first page (CON-175). Row-level security decides
// what each person gets.

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

export const LEAD_KIND: Record<string, string> = {
  photo: fr("Photo à chiffrer"), contact: fr("Message boutique"), abandoned: fr("Panier abandonné"), assistant: fr("Conseiller en ligne"),
};

/** a row shows two lines of it; the rest stays on the record and in the search */
const short = (s: string | null) => (s ? s.slice(0, 200) : null);

export type LeadExtra = { upload: string | null; ai: string | null; handled: boolean };
export type Entry = InboxEntry & { lead?: LeadExtra };

/** the state follows from the kind and the status; anything the states do not name is spam */
const entry = (i: InboxItem, channel: Channel, text: (string | null)[], more: Partial<Entry> = {}): Entry =>
  ({ ...i, channel, text, state: stateOf(i.kind, i.status) ?? "spam", follower: null, ...more });

async function read<T>(chunk: Parameters<typeof readAll<T>>[0], key: (row: T) => string, make: (row: T) => Entry): Promise<ReadAll<Entry>> {
  const r = await readAll(chunk, key);
  return { ...r, rows: r.rows.map(make) };
}

const requests = (sb: Sb, me: string, now: Date) =>
  read(
    (from, to) => sb.from("request_list")
      .select("id, number, status, source, topic, city, created_at, first_reply_at, duplicate, client_name, client_phone, client_email, assigned_to")
      .in("status", [...statusesOf("request"), "spam"] as Status[])
      .order("created_at", { ascending: false }).order("id").range(from, to),
    (r) => r.id!,
    (r) => {
      const tags: InboxItem["tags"] = [{ label: SOURCE[r.source as Source], tone: r.source === "configurator" ? "brass" : undefined }];
      if (r.status !== "new") tags.push({ label: STATUS[r.status as Status] });
      if (r.duplicate) tags.push({ label: fr("Doublon possible"), tone: "bad" });
      return entry({
        key: `request:${r.id}`, kind: "request", ref: r.number!, who: r.client_name ?? "", phone: r.client_phone,
        summary: short([r.topic, r.city].filter(Boolean).join(", ")), at: r.created_at!, status: r.status!,
        late: isInboxLate("request", r.status!, r.created_at!, !!r.first_reply_at, now), href: `/admin/requests/${r.number}`, tags,
      }, r.source as Source, [r.number, r.client_name, r.client_email], { follower: !r.assigned_to ? "none" : r.assigned_to === me ? "me" : "other" });
    },
  );

const leads = (sb: Sb, now: Date) =>
  read(
    (from, to) => sb.from("leads").select("id, created_at, kind, name, phone, message, upload, analysis, handled")
      .order("created_at", { ascending: false }).order("id").range(from, to),
    (l) => l.id,
    (l) => {
      const status = l.handled ? "handled" : "open";
      const a = l.analysis as { summary_fr?: string } | null;
      return entry({
        key: `lead:${l.id}`, kind: "lead", ref: null, who: l.name ?? "", phone: l.phone,
        summary: short(l.message), at: l.created_at, status, late: isInboxLate("lead", status, l.created_at, false, now),
        href: "", tags: [{ label: LEAD_KIND[l.kind] ?? l.kind }],
      }, "lead", [l.name, l.message], { lead: { upload: photoRef(l.upload), ai: a?.summary_fr ?? null, handled: l.handled } });
    },
  );

const shop = (sb: Sb, now: Date) =>
  read(
    (from, to) => sb.from("shop_orders").select("ref, created_at, status, customer_name, phone, city, total_c, has_estimate")
      .in("status", statusesOf("shop") as ("new" | "confirmed")[]).order("created_at", { ascending: false }).order("ref").range(from, to),
    (o) => o.ref,
    (o) => entry({
      key: `shop:${o.ref}`, kind: "shop", ref: o.ref, who: o.customer_name, phone: o.phone,
      summary: [formatMAD(o.total_c), o.city].filter(Boolean).join(", "), at: o.created_at, status: o.status,
      late: isInboxLate("shop", o.status, o.created_at, false, now), href: `/admin/commandes/${o.ref}`,
      tags: [{ label: o.status === "new" ? fr("À confirmer") : fr("Confirmée"), tone: o.status === "new" ? "brass" : undefined }, ...(o.has_estimate ? [{ label: fr("Prix estimé") }] : [])],
    }, "shop", [o.ref, o.customer_name]),
  );

const reviews = (sb: Sb) =>
  read(
    (from, to) => sb.from("reviews").select("id, stars, text, author, status, created_at, clients(name, phone)")
      .in("status", statusesOf("review") as ("new" | "approved" | "hidden")[]).order("created_at", { ascending: false }).order("id").range(from, to),
    (r) => r.id,
    (r) => entry({
      key: `review:${r.id}`, kind: "review", ref: null, who: r.clients?.name ?? r.author ?? "", phone: r.clients?.phone ?? null,
      summary: short(r.text), at: r.created_at, status: r.status, late: false,
      href: r.status === "new" ? "/admin/reviews" : `/admin/reviews?tab=${r.status}`,
      tags: [{ label: `${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)}`, tone: r.stars <= 2 ? "bad" : undefined }],
    }, "review", [r.clients?.name ?? null, r.author, r.text]),
  );

const sav = (sb: Sb, now: Date) =>
  read(
    (from, to) => sb.from("aftersales_cases").select("number, kind, status, created_at, orders(number, clients(name, phone))")
      .in("status", statusesOf("sav") as ("open" | "in_progress" | "resolved")[]).order("created_at", { ascending: false }).order("number").range(from, to),
    (c) => c.number,
    (c) => entry({
      key: `sav:${c.number}`, kind: "sav", ref: c.number, who: c.orders?.clients?.name ?? "", phone: c.orders?.clients?.phone ?? null,
      summary: [CASE_KIND[c.kind as CaseKind], c.orders?.number].filter(Boolean).join(", "), at: c.created_at, status: c.status,
      late: isInboxLate("sav", c.status, c.created_at, false, now), href: `/admin/sav/${c.number}`,
      tags: c.status === "in_progress" ? [{ label: fr("En cours") }] : [],
    }, "sav", [c.number, c.orders?.number ?? null, c.orders?.clients?.name ?? null]),
  );

/** one source that cannot be read leaves the others on screen; the page says part is missing */
export async function loadInbox(me: string, now: Date): Promise<{ items: Entry[]; capped: boolean; failed: boolean }> {
  const sb = await supabaseServer();
  const none = (): ReadAll<Entry> => ({ rows: [], capped: false, failed: true });
  const sources: Record<InboxKind, Promise<ReadAll<Entry>>> = { request: requests(sb, me, now), lead: leads(sb, now), shop: shop(sb, now), review: reviews(sb), sav: sav(sb, now) };
  const lists = await Promise.all(Object.values(sources).map((s) => s.catch(none)));
  return { items: lists.flatMap((l) => l.rows), capped: lists.some((l) => l.capped), failed: lists.some((l) => l.failed) };
}
