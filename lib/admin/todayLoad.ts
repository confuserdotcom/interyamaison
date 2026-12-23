import "server-only";
import type { T } from "@/lib/admin/i18n/core";
import { ORDER_STATUS as SHOP_STATUS } from "@/lib/admin/orders";
import { TZ, formatDay, localToUtc, todayLocal } from "@/lib/admin/time";
import { type Task, rankTasks } from "@/lib/admin/today";
import { CASE_KIND, CASE_STATUS, type CaseKind, type CaseStatus } from "@/lib/aftersales/labels";
import { getBusiness } from "@/lib/businessFacts";
import type { Ctx } from "@/lib/admin/commands/types";
import { SLOT_LABEL, type DeliveryStatus, type Mode, deliveryLabel, groupDeliveries, isSlot } from "@/lib/deliveries/plan";
import { emailSender } from "@/lib/integrations/email";
import { formatMAD } from "@/lib/money";
import type { Todo } from "@/app/admin/(app)/reminders/RemindersCard";
import { SOURCE, type Source, isLate, waited } from "@/lib/requests/labels";
import { type Unit, qtyLabel } from "@/lib/stock/bom";
import { KIND_LABEL, type Kind, addDays, visitLabel, type VisitStatus } from "@/lib/visits/plan";

/** unanswered requests shown on Today; the rest are one click away in the Inbox */
const SHOWN = 8;

/** a to-do row: what and who on the left, when on the right, a call and WhatsApp when there is a number */
export type Row = Task & { when: string; hook: Record<string, string> };

/**
 * What waits on the atelier today, read as the person (row-level security applies): the ranked
 * to-do list, the day's agenda and the reminders to send. The Today page draws it and the
 * assistant's `today` tool reads it out, so both always say the same thing (CON-334).
 */
export async function loadToday(sb: Ctx["sb"], t: T, now: Date = new Date()) {
  const soon = new Date(now.getTime() + 36 * 3_600_000).toISOString();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();

  const day = todayLocal(now);
  const dayStart = localToUtc(`${day}T00:00`) ?? now, dayEnd = localToUtc(`${addDays(day, 1)}T00:00`) ?? now;
  const [{ data: waiting, count }, { data: reminders }, { data: trips }, { data: visits }, { data: team }, { data: low }] = await Promise.all([
    sb.from("request_list").select("number, client_name, client_phone, source, created_at, city", { count: "exact" })
      .eq("status", "new").is("first_reply_at", null).order("created_at").limit(SHOWN),
    sb.from("request_events").select("id, at, remind_at, body, request_id, requests(number, status, clients(name, phone))")
      .not("remind_at", "is", null).gte("remind_at", weekAgo).lte("remind_at", soon).order("remind_at").limit(40),
    sb.from("delivery_list").select("id, number, client_name, mode, status, planned_on, slot, city, client_city, courier, install")
      .in("status", ["planned", "out"]).order("planned_on").order("created_at").limit(100),
    sb.from("appointment_list").select("id, kind, status, starts_at, address, city, staff_id, client_id, client_name, request_number")
      .neq("status", "cancelled").gte("starts_at", dayStart.toISOString()).lt("starts_at", dayEnd.toISOString()).order("starts_at"),
    sb.from("profiles").select("id, full_name"),
    sb.from("material_list").select("id, name, unit, available, min_qty").eq("low", true).order("name").limit(20),
  ]);
  // quotes to follow up by hand: the client has no e-mail, or e-mails are not on yet
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const [{ data: follow }, { data: sentQuotes }, { data: fresh }, { data: todo }, business] = await Promise.all([
    sb.from("automations").select("enabled, wait").eq("id", "quote_followup").maybeSingle(),
    sb.from("quotes").select("number, sent_at, valid_until, request_id, total_c, clients(name, email, phone, demo)")
      .eq("status", "sent").gte("sent_at", monthAgo).order("sent_at").limit(60),
    sb.from("reviews").select("id, stars, created_at, orders(number), clients(name)").eq("status", "new").order("created_at", { ascending: false }).limit(SHOWN),
    sb.rpc("reminders_todo"),
    getBusiness(),
  ]);
  const mailOn = !!emailSender();
  const cutoff = new Date(now.getTime() - (follow?.wait ?? 3) * 86_400_000).toISOString();
  const quoteReqs = [...new Set((sentQuotes ?? []).map((q) => q.request_id).filter((x): x is string => !!x))];
  const { data: contacts } = quoteReqs.length
    // a reply by hand, or the automatic follow-up on WhatsApp (an auto_reply after the quote went out)
    ? await sb.from("request_events").select("request_id, at").in("request_id", quoteReqs).in("kind", ["whatsapp", "call", "email", "auto_reply"])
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
    ? await sb.from("request_events").select("request_id, at").in("request_id", ids).in("kind", ["whatsapp", "call", "email"])
    : { data: [] };
  const due = (reminders ?? []).filter((r) =>
    r.requests && !["lost", "spam", "quoted"].includes(r.requests.status) &&
    !(later ?? []).some((l) => l.request_id === r.request_id && l.at > r.at));

  // the web shop: checkout orders to confirm, pieces ready to go, leads to handle; open after-sales
  const [{ data: shopNew }, { data: shopReady }, { count: shopLeads }, { data: sav, count: savOpen }, { data: receipts }] = await Promise.all([
    sb.from("shop_orders").select("ref, created_at, customer_name, phone, total_c, status, has_estimate").in("status", ["new", "confirmed"]).order("created_at", { ascending: false }).limit(SHOWN),
    sb.from("shop_orders").select("ref, customer_name, city, updated_at").eq("status", "ready").order("updated_at", { ascending: false }).limit(SHOWN),
    sb.from("leads").select("id", { count: "exact", head: true }).eq("handled", false),
    sb.from("aftersales_cases").select("number, kind, status, created_at, orders(clients(name, phone))", { count: "exact" }).in("status", ["open", "in_progress"]).order("created_at").limit(SHOWN),
    sb.from("shop_receipts").select("id, created_at, expected_c, shop_orders!inner(ref, customer_name, phone, status)").eq("status", "waiting").neq("shop_orders.status", "cancelled").order("created_at").limit(SHOWN),
  ]);

  // ---- the to-do list: every source becomes a task, then one ranking decides the order
  const day1 = (d: string) => `${formatDay(d)}`;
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
      key: `d-${d.id}`, kind: "delivery", who: d.client_name, href: `/admin/orders/${d.number}?tab=livraison#livraison`,
      what: t("Livraison {n} pas encore faite", { n: d.number }), at: null, late: true, when: t("prévue le {day}", { day: day1(d.planned_on!) }),
      hook: { "data-today-delivery": d.number },
    })),
    ...g.tomorrow.map((d): Row => ({
      key: `d-${d.id}`, kind: "delivery", who: d.client_name, href: `/admin/orders/${d.number}?tab=livraison#livraison`,
      what: t(d.install ? "Préparer la livraison {n}, avec pose" : "Préparer la livraison {n}", { n: d.number }),
      at: dayEnd.toISOString(), late: false, when: t("demain") + (isSlot(d.slot) ? `, ${t(SLOT_LABEL[d.slot]).toLowerCase()}` : ""),
      hook: { "data-today-delivery": d.number },
    })),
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
  const more = (count ?? 0) - (waiting?.length ?? 0);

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
      href: `/admin/orders/${d.number}?tab=livraison#livraison`, hook: { "data-today-delivery": d.number },
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return { rows, groups, more, agenda, unanswered: count ?? 0, visitsToday: visits?.length ?? 0, tripsToday: g.today.length, savOpen, toRemind, atelier: business.name, place };
}
