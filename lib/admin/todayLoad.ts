import "server-only";
import type { T } from "@/lib/admin/i18n/core";
import { ORDER_STATUS as SHOP_STATUS } from "@/lib/admin/orders";
import { TZ, formatDay, localToUtc, todayLocal } from "@/lib/admin/time";
import { readAll } from "@/lib/admin/paging/readAll";
import { type Role, can } from "@/lib/admin/permissions/matrix";
import { ORDER_TODO, type Task, type TaskKind, invoiceDue, rankTasks } from "@/lib/admin/today";
import { CASE_KIND, CASE_STATUS, type CaseKind, type CaseStatus } from "@/lib/aftersales/labels";
import { getBusiness } from "@/lib/businessFacts";
import type { Ctx } from "@/lib/admin/commands/types";
import { SLOT_LABEL, type DeliveryStatus, type Mode, deliveryLabel, groupDeliveries, isSlot } from "@/lib/deliveries/plan";
import { emailSender } from "@/lib/integrations/email";
import { OWED_COLS, toInvoiceRow } from "@/lib/invoices/read";
import { type InvoiceItem, toInvoiceItems } from "@/lib/invoices/view";
import { formatMAD } from "@/lib/money";
import type { Todo } from "@/app/admin/(app)/reminders/RemindersCard";
import { SOURCE, type Source, isLate, waited } from "@/lib/requests/labels";
import type { OrderStatus } from "@/lib/quotes/labels";
import { type Unit, qtyLabel } from "@/lib/stock/bom";
import { KIND_LABEL, type Kind, addDays, mondayOf, visitLabel, type VisitStatus } from "@/lib/visits/plan";

/** the most rows of one kind read for the list; `over` counts the others and says where they are */
const MAX = 50;
export type Over = { kind: TaskKind; n: number; href: string };

/** a to-do row: what and who on the left, when on the right, a call and WhatsApp when there is a number */
export type Row = Task & { when: string; hook: Record<string, string> };

/**
 * What waits on the atelier today, read as the person (row-level security applies): the ranked
 * to-do list, the day's agenda and the reminders to send. The Today page draws it and the
 * assistant's `today` tool reads it out, so both always say the same thing (CON-334). No model call:
 * every row is a query and a fixed rule (CON-340).
 *
 * `role` leaves out what this person has no page for: unpaid invoices are read only for those who
 * may see the invoices, on top of what the database lets through.
 */
export async function loadToday(sb: Ctx["sb"], role: Role, t: T, now: Date = new Date()) {
  // a list that could not be read must not look like a day with nothing to do
  let failed = false;
  const read = async <R extends { error: unknown }>(q: PromiseLike<R>): Promise<R> => {
    const r = await q;
    if (r.error) { failed = true; console.error("[admin today]", r.error); }
    return r;
  };
  // the artisan may not read the orders, which hold prices: the database hands them the work and the
  // trips without money or phone, and each row opens their own list instead of an order's page (CON-435)
  const opens = can(role, "sales.read");
  const orderHref = (n: string) => (opens ? `/admin/orders/${n}` : `/admin/production?q=${n}`);
  const tripHref = (n: string) => (opens ? `/admin/orders/${n}?tab=livraison#livraison` : `/admin/deliveries?q=${n}`);
  const promisedOrders = async () => {
    const open = Object.keys(ORDER_TODO) as OrderStatus[], sunday = addDays(mondayOf(todayLocal(now)), 6);
    if (opens) {
      const r = await sb.from("orders").select("number, status, due_on, clients(name, phone)", { count: "exact" })
        .in("status", open).lte("due_on", sunday).order("due_on").order("number").limit(MAX);
      return { ...r, data: r.data?.map((o) => ({ number: o.number, status: o.status, due_on: o.due_on, client: o.clients?.name, phone: o.clients?.phone })) ?? null };
    }
    const r = await sb.rpc("workshop_orders", undefined, { count: "exact" }).select("number, status, due_on, client_name")
      .in("status", open).lte("due_on", sunday).order("due_on").order("number").limit(MAX);
    return { ...r, data: r.data?.map((o) => ({ number: o.number, status: o.status, due_on: o.due_on, client: o.client_name, phone: null })) ?? null };
  };
  const soon = new Date(now.getTime() + 36 * 3_600_000).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();

  const day = todayLocal(now);
  const dayStart = localToUtc(`${day}T00:00`) ?? now, dayEnd = localToUtc(`${addDays(day, 1)}T00:00`) ?? now;
  const [{ data: waiting, count }, { data: reminders }, { data: trips }, { data: visits }, { data: team }, { data: low, count: lowCount }, { data: promised, count: promisedCount }] = await Promise.all([
    read(sb.from("request_list").select("number, client_name, client_phone, source, created_at, city", { count: "exact" })
      .eq("status", "new").is("first_reply_at", null).order("created_at").limit(MAX)),
    read(sb.from("request_events").select("id, at, remind_at, body, request_id, requests(number, status, clients(name, phone))")
      .not("remind_at", "is", null).gte("remind_at", weekAgo).lte("remind_at", soon).order("remind_at").limit(40)),
    read((opens ? sb.from("delivery_list") : sb.rpc("workshop_deliveries")).select("id, number, client_name, mode, status, planned_on, slot, city, client_city, courier, install, created_at")
      .in("status", ["planned", "out"]).order("planned_on").order("created_at").limit(100)),
    read(sb.from("appointment_list").select("id, kind, status, starts_at, address, city, staff_id, client_id, client_name, request_number")
      .neq("status", "cancelled").gte("starts_at", dayStart.toISOString()).lt("starts_at", dayEnd.toISOString()).order("starts_at")),
    read(sb.from("profiles").select("id, full_name")),
    read(sb.from("material_list").select("id, name, unit, available, min_qty", { count: "exact" }).eq("low", true).order("name").limit(MAX)),
    // promised to a client, late or due by Sunday, and still in the atelier's hands
    read(promisedOrders()),
  ]);
  // quotes to follow up by hand: the client has no e-mail, or e-mails are not on yet
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const [{ data: autos }, { data: sentQuotes }, { data: fresh, count: freshCount }, { data: todo }, business, owed] = await Promise.all([
    read(sb.from("automations").select("id, enabled, wait").in("id", ["quote_followup", "balance_due"])),
    read(sb.from("quotes").select("number, sent_at, valid_until, request_id, total_c, clients(name, email, phone, demo)")
      .eq("status", "sent").gte("sent_at", monthAgo).order("sent_at").limit(60)),
    // the database shows reviews to the whole team; the page that answers them is for those who follow sales
    can(role, "sales.read")
      ? read(sb.from("reviews").select("id, stars, created_at, orders(number), clients(name)", { count: "exact" }).eq("status", "new").order("created_at", { ascending: false }).limit(MAX))
      : { data: [], count: 0, error: null },
    // sending them is for those who follow sales: the database refuses the others
    can(role, "sales.write") ? read(sb.rpc("reminders_todo")) : { data: [], error: null },
    getBusiness(),
    can(role, "invoices.read") ? unpaidInvoices(sb) : { items: [], failed: false },
  ]);
  if (owed.failed) failed = true;
  const follow = autos?.find((a) => a.id === "quote_followup"), balanceWait = autos?.find((a) => a.id === "balance_due")?.wait ?? 3;
  const mailOn = !!emailSender();
  const cutoff = new Date(now.getTime() - (follow?.wait ?? 3) * 86_400_000).toISOString();
  const quoteReqs = [...new Set((sentQuotes ?? []).map((q) => q.request_id).filter((x): x is string => !!x))];
  const { data: contacts } = quoteReqs.length
    // a reply by hand, or the automatic follow-up on WhatsApp (an auto_reply after the quote went out)
    ? await read(sb.from("request_events").select("request_id, at").in("request_id", quoteReqs).in("kind", ["whatsapp", "call", "email", "auto_reply"]))
    : { data: [] };
  const toFollow = !follow?.enabled ? [] : (sentQuotes ?? []).filter((q) =>
    q.sent_at && q.sent_at <= cutoff && !q.clients?.demo && (!q.valid_until || q.valid_until >= day) &&
    (!mailOn || !q.clients?.email) &&
    // someone already wrote or called after the quote went out
    !(contacts ?? []).some((c) => c.request_id === q.request_id && new Date(c.at).getTime() > new Date(q.sent_at!).getTime() + 3_600_000));
  // client reminders the hourly job cannot send: no e-mail address, or e-mails not on yet
  const toRemind = ((todo ?? []) as unknown as Todo[]).filter((r) => !mailOn || !r.has_email);
  const place = [business.street, business.city].filter(Boolean).join(", ") || null;
  const names = new Map((team ?? []).map((p) => [p.id, p.full_name]));
  const hour = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)).replace(":", " h ");
  type Trip = { id: string; number: string; client_name: string; mode: Mode; status: DeliveryStatus; planned_on: string | null; slot: string | null; city: string | null; client_city: string | null; courier: string | null; install: boolean };
  const g = groupDeliveries((trips ?? []) as Trip[], day);
  // a call back is done once someone answered the client again after it was set
  const ids = [...new Set((reminders ?? []).map((r) => r.request_id))];
  const { data: later } = ids.length
    ? await read(sb.from("request_events").select("request_id, at").in("request_id", ids).in("kind", ["whatsapp", "call", "email"]))
    : { data: [] };
  const due = (reminders ?? []).filter((r) =>
    r.requests && !["lost", "spam", "quoted"].includes(r.requests.status) &&
    !(later ?? []).some((l) => l.request_id === r.request_id && l.at > r.at));

  // the web shop: checkout orders to confirm, pieces ready to go, leads to handle; open after-sales
  const [{ data: shopNew, count: shopNewCount }, { data: shopReady, count: shopReadyCount }, { count: shopLeads }, { data: sav, count: savOpen }, { data: receipts, count: receiptCount }] = await Promise.all([
    read(sb.from("shop_orders").select("ref, created_at, customer_name, phone, total_c, status, has_estimate", { count: "exact" }).in("status", ["new", "confirmed"]).order("created_at").limit(MAX)),
    read(sb.from("shop_orders").select("ref, customer_name, city, updated_at", { count: "exact" }).eq("status", "ready").order("updated_at").limit(MAX)),
    read(sb.from("leads").select("id", { count: "exact", head: true }).eq("handled", false)),
    read(sb.from("aftersales_cases").select("number, kind, status, created_at, orders(clients(name, phone))", { count: "exact" }).in("status", ["open", "in_progress"]).order("created_at").limit(MAX)),
    read(sb.from("shop_receipts").select("id, created_at, expected_c, shop_orders!inner(ref, customer_name, phone, status)", { count: "exact" }).eq("status", "waiting").neq("shop_orders.status", "cancelled").order("created_at").limit(MAX)),
  ]);
  // a ready order whose trip is planned has nothing left to do before that day, which has its own row
  const planned = new Set((trips ?? []).filter((d) => d.planned_on).map((d) => d.number));
  const orders = (promised ?? []).filter((o) => !(["ready", "out_for_delivery"].includes(o.status) && planned.has(o.number)));

  // ---- the to-do list: every source becomes a task, then one ranking decides the order
  const day1 = (d: string) => `${formatDay(d)}`;
  const startOf = (d: string) => (localToUtc(`${d}T00:00`) ?? now).toISOString();
  const rows: Row[] = [
    ...(waiting ?? []).map((r): Row => ({
      key: `r-${r.number}`, kind: "request", who: r.client_name ?? r.number!, href: `/admin/requests/${r.number}`,
      what: t("Répondre à la demande {n}, {source}", { n: r.number!, source: t(SOURCE[r.source as Source]) }) + (r.city ? `, ${r.city}` : ""),
      at: r.created_at, late: isLate(r.created_at!, now), phone: r.client_phone, when: t("attend depuis {time}", { time: waited(r.created_at!, now, t) }),
      hook: { "data-today-request": r.number! },
    })),
    ...due.map((r): Row => ({
      key: `c-${r.id}`, kind: "callback", who: r.requests!.clients?.name ?? r.requests!.number, href: `/admin/requests/${r.requests!.number}`,
      what: r.body ? t("Rappeler : {note}", { note: r.body }) : t("Rappeler pour {n}", { n: r.requests!.number }),
      at: r.remind_at, late: r.remind_at! < now.toISOString(), phone: r.requests!.clients?.phone, when: hour(r.remind_at!),
      hook: { "data-callback": r.requests!.number },
    })),
    ...toFollow.map((q): Row => ({
      key: `q-${q.number}`, kind: "quote", who: q.clients?.name ?? q.number, href: `/admin/quotes/${q.number}`,
      what: t("Relancer le devis {n}, {total}", { n: q.number, total: formatMAD(q.total_c) }),
      at: q.sent_at, late: false, phone: q.clients?.phone, when: t("envoyé le {day}", { day: day1(todayLocal(new Date(q.sent_at!))) }),
      hook: { "data-follow-quote": q.number },
    })),
    // a client says they paid: somebody looks at the account and answers (CON-298)
    ...(receipts ?? []).map((r): Row => ({
      key: `rc-${r.id}`, kind: "shop", who: r.shop_orders.customer_name, href: `/admin/commandes/${r.shop_orders.ref}#recus`,
      what: t("Vérifier le reçu de {total}, commande {n}", { n: r.shop_orders.ref, total: formatMAD(r.expected_c) }),
      at: r.created_at, late: isLate(r.created_at, now), phone: r.shop_orders.phone, when: t("Reçu à vérifier"),
      hook: { "data-today-receipt": r.shop_orders.ref },
    })),
    ...(shopNew ?? []).map((o): Row => ({
      key: `s-${o.ref}`, kind: "shop", who: o.customer_name, href: `/admin/commandes/${o.ref}`,
      what: t(o.status === "new" ? "Confirmer la commande {n}, {total}" : "Préparer la commande {n}, {total}", { n: o.ref, total: formatMAD(o.total_c) })
        + (o.has_estimate ? t(", prix à confirmer") : ""),
      at: o.created_at, late: o.status === "new" && isLate(o.created_at, now), phone: o.phone, when: t(SHOP_STATUS[o.status].label),
      hook: { "data-today-shop-order": o.ref },
    })),
    ...(shopReady ?? []).map((o): Row => ({
      key: `sr-${o.ref}`, kind: "delivery", who: o.customer_name, href: `/admin/commandes/${o.ref}`,
      what: t("Livrer la commande {n}", { n: o.ref }) + (o.city ? `, ${o.city}` : ""), at: null, late: false, when: t("Prête"), hook: {},
    })),
    ...(shopLeads ? [{
      key: "leads", kind: "shop" as const, who: t.n(shopLeads, "{n} demande boutique", "{n} demandes boutique"), href: "/admin/requests?f=channel:lead,state:todo",
      what: t("Photos, messages et commandes non terminées"), at: null, late: false, when: "", hook: { "data-today-leads": String(shopLeads) },
    }] : []),
    ...g.late.map((d): Row => ({
      key: `d-${d.id}`, kind: "delivery", who: d.client_name, href: tripHref(d.number),
      what: t("Livraison {n} pas encore faite", { n: d.number }), at: startOf(d.planned_on!), late: true, when: t("prévue le {day}", { day: day1(d.planned_on!) }),
      hook: { "data-today-delivery": d.number },
    })),
    ...g.tomorrow.map((d): Row => ({
      key: `d-${d.id}`, kind: "delivery", who: d.client_name, href: tripHref(d.number),
      what: t(d.install ? "Préparer la livraison {n}, avec pose" : "Préparer la livraison {n}", { n: d.number }),
      at: dayEnd.toISOString(), late: false, when: t("demain") + (isSlot(d.slot) ? `, ${t(SLOT_LABEL[d.slot]).toLowerCase()}` : ""),
      hook: { "data-today-delivery": d.number },
    })),
    ...orders.map((o): Row => ({
      key: `o-${o.number}`, kind: "order", who: o.client ?? o.number, href: orderHref(o.number),
      what: t(ORDER_TODO[o.status]!, { n: o.number }), at: startOf(o.due_on!), late: o.due_on! < day, phone: o.phone,
      when: o.due_on === day ? t("promise aujourd'hui") : t("promise le {day}", { day: day1(o.due_on!) }),
      hook: { "data-today-order": o.number },
    })),
    ...owed.items.slice(0, MAX).map(({ i, deliveredOn }): Row => {
      const { late, on } = invoiceDue({ issuedOn: i.issuedOn, deliveredOn, wait: balanceWait, today: day });
      return {
        key: `f-${i.number}`, kind: "invoice", who: i.client || i.buyer, href: `/admin/orders/${i.order}?tab=paiements`,
        what: t("Encaisser {total}, facture {n}", { total: formatMAD(i.dueC), n: i.number }), at: on && startOf(on), late, phone: i.phone,
        when: deliveredOn ? t("livrée le {day}", { day: day1(deliveredOn) }) : t("émise le {day}", { day: day1(i.issuedOn) }),
        hook: { "data-today-invoice": i.number },
      };
    }),
    ...(sav ?? []).map((k): Row => ({
      key: `k-${k.number}`, kind: "sav", who: k.orders?.clients?.name ?? k.number, href: `/admin/sav/${k.number}`,
      what: `${t(CASE_KIND[k.kind as CaseKind])}, ${t(CASE_STATUS[k.status as CaseStatus]).toLowerCase()}`,
      at: k.created_at, late: now.getTime() - new Date(k.created_at).getTime() > 7 * 86_400_000, phone: k.orders?.clients?.phone,
      when: t("ouvert le {day}", { day: day1(k.created_at.slice(0, 10)) }), hook: {},
    })),
    ...(fresh ?? []).map((r): Row => ({
      key: `v-${r.id}`, kind: "review", who: r.clients?.name ?? t("Client"), href: "/admin/reviews",
      what: r.orders?.number ? t("Lire l'avis sur {n}, {stars} sur 5", { n: r.orders.number, stars: r.stars }) : t("Lire l'avis sur une commande, {stars} sur 5", { stars: r.stars }), at: r.created_at, late: false, when: "★".repeat(r.stars),
      hook: { "data-today-review": r.orders?.number ?? "" },
    })),
    ...(low ?? []).map((m): Row => ({
      key: `m-${m.id}`, kind: "stock", who: m.name, href: `/admin/stock/${m.id}`,
      what: t("Racheter : {free} libre, minimum {min}", { free: qtyLabel(Number(m.available), m.unit as Unit, t), min: qtyLabel(Number(m.min_qty), m.unit as Unit, t) }),
      at: null, late: false, when: "", hook: { "data-low-item": "" },
    })),
  ];
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const groups = rankTasks(rows, now, dayEnd).map((gr) => ({ ...gr, rows: gr.tasks.map((task) => byKey.get(task.key)!) }));
  const beyond = (kind: TaskKind, href: string, all: number | null, shown: unknown[] | null): Over => ({ kind, href, n: Math.max(0, (all ?? 0) - (shown?.length ?? 0)) });
  const over = [
    beyond("request", "/admin/requests?f=status:new", count, waiting),
    beyond("shop", "/admin/orders?f=source:site,stage:confirm,stage:open", (shopNewCount ?? 0) + (shopReadyCount ?? 0) + (receiptCount ?? 0), [...(shopNew ?? []), ...(shopReady ?? []), ...(receipts ?? [])]),
    beyond("order", opens ? "/admin/orders?f=promised:overdue,promised:week,stage:open" : "/admin/production?f=promised:overdue,promised:week", promisedCount, promised),
    beyond("invoice", "/admin/invoices?f=state:partial,state:unpaid", owed.items.length, owed.items.slice(0, MAX)),
    beyond("sav", "/admin/sav", savOpen, sav),
    beyond("review", "/admin/reviews", freshCount, fresh),
    beyond("stock", "/admin/stock?f=level:low", lowCount, low),
  ].filter((o) => o.n > 0);

  // ---- the day's agenda: visits and today's trips, in order of time
  const SLOT_AT = { morning: "09:00", afternoon: "14:00", evening: "18:00" } as const;
  type Visit = NonNullable<typeof visits>[number];
  const visitWhat = (a: Visit, where: (string | null)[]) => [t(KIND_LABEL[a.kind as Kind]), a.kind === "measure" ? where.filter(Boolean).join(", ") : "", a.staff_id ? names.get(a.staff_id) ?? t("ancien membre") : ""].filter(Boolean).join(" · ");
  const tripWhat = (d: Trip) => [d.mode === "courier" ? d.courier : t("Camionnette"), d.install ? t("avec pose") : "", d.city ?? d.client_city ?? ""].filter(Boolean).join(" · ");
  const agenda = [
    ...(visits ?? []).map((a) => ({
      key: a.id!, at: a.starts_at!, icon: a.kind === "measure" ? "measure" as const : "showroom" as const,
      time: a.status === "planned" ? hour(a.starts_at!) : t(visitLabel(a.status as VisitStatus, a.kind as Kind)),
      who: a.client_name ?? "", what: visitWhat(a, [a.address, a.city]),
      // for the assistant: the street stays on the site (CON-342)
      noStreet: visitWhat(a, [a.city]),
      href: a.request_number ? `/admin/requests/${a.request_number}#visite` : `/admin/clients/${a.client_id}#visite`,
      hook: { "data-today-visit": a.kind! },
    })),
    ...g.today.map((d) => ({
      key: d.id, at: (localToUtc(`${day}T${isSlot(d.slot) ? SLOT_AT[d.slot] : "12:00"}`) ?? now).toISOString(), icon: "delivery" as const,
      time: d.status === "out" ? t(deliveryLabel(d.status, d.mode)) : isSlot(d.slot) ? t(SLOT_LABEL[d.slot]) : t("Dans la journée"),
      who: d.client_name, what: tripWhat(d), noStreet: tripWhat(d),
      href: tripHref(d.number), hook: { "data-today-delivery": d.number },
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return { rows, groups, over, failed, agenda, unanswered: count ?? 0, visitsToday: visits?.length ?? 0, tripsToday: g.today.length, savOpen, toRemind, atelier: business.name, place };
}

/**
 * The invoices with money still to collect, oldest first. Paid or not is the ledger's word, by the
 * same rules as the Invoices list (`toInvoiceItems`): money a courier holds is not the client's debt,
 * and an invoice cancelled by a credit note, or whose order was cancelled, owes nothing.
 */
async function unpaidInvoices(sb: Ctx["sb"]): Promise<{ items: { i: InvoiceItem; deliveredOn: string | null }[]; failed: boolean }> {
  const [bills, credits] = await Promise.all([
    readAll((a, b) => sb.from("invoices").select(`${OWED_COLS}, sold:orders!inner(status, deliveries(status, delivered_at))`)
      .eq("kind", "invoice").neq("sold.status", "cancelled")
      .gt("ledger.left_c", 0).order("issued_on").order("id").range(a, b), (r) => r.id),
    readAll((a, b) => sb.from("invoices").select("credits").eq("kind", "credit").order("id").range(a, b), (r) => r.credits ?? ""),
  ]);
  if (bills.failed || credits.failed) console.error("[admin today] invoices could not be read");
  const cancelled = new Set(credits.rows.map((c) => c.credits));
  const open = bills.rows.filter((r) => !cancelled.has(r.id));
  // the first trip that arrived, as the "Soldes dus" alert counts it; unknown to the accountant,
  // who does not read deliveries: the invoice is then listed as due, never as late
  const deliveredOn = new Map(open.map((r) => {
    const days = r.sold.deliveries.flatMap((d) => (d.status === "delivered" && d.delivered_at ? [d.delivered_at] : [])).sort();
    return [r.id, ["delivered", "done"].includes(r.sold.status) && days[0] ? todayLocal(new Date(days[0])) : null] as const;
  }));
  const items = toInvoiceItems(open.map((r) => toInvoiceRow({ ...r, order: r.ledger }))).filter((i) => i.dueC > 0);
  return { items: items.map((i) => ({ i, deliveredOn: deliveredOn.get(i.id) ?? null })), failed: bills.failed || credits.failed };
}
