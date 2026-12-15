import {
  BarChart3, Bell, CalendarDays, FileText, Inbox, MessageCircle, Package, Phone, PhoneCall, Ruler, ShoppingBag, Star, Store,
  Truck, Wrench, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { CASE_KIND, CASE_STATUS, type CaseKind, type CaseStatus } from "@/lib/aftersales/labels";
import { TZ, formatDay, localToUtc, todayLocal } from "@/lib/admin/time";
import { SLOT_LABEL, type DeliveryStatus, type Mode, deliveryLabel, groupDeliveries, isSlot } from "@/lib/deliveries/plan";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { emailSender } from "@/lib/integrations/email";
import { pushSender } from "@/lib/integrations/push";
import { formatMAD } from "@/lib/money";
import { ORDER_STATUS as SHOP_STATUS } from "@/lib/admin/orders";
import { toE164, waDigits } from "@/lib/admin/phone";
import { type Bucket, type Task, type TaskKind, rankTasks } from "@/lib/admin/today";
import { mad } from "@/lib/shop/order";
import { SOURCE, type Source, isLate, waited } from "@/lib/requests/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { KIND_LABEL, type Kind, addDays, visitLabel, type VisitStatus } from "@/lib/visits/plan";
import { getBusiness } from "@/lib/businessFacts";
import { Alert } from "../Alert";
import { RemindersCard, type Todo } from "./reminders/RemindersCard";
import { type Unit, qtyLabel } from "@/lib/stock/bom";

export const metadata = { title: "Aujourd'hui" };

const today = () => {
  const s = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return s[0].toUpperCase() + s.slice(1);
};

/** unanswered requests shown on Today; the rest are one click away in the Inbox */
const SHOWN = 8;

const ICON: Record<TaskKind, LucideIcon> = {
  request: Inbox, callback: PhoneCall, quote: FileText, shop: ShoppingBag, delivery: Truck, sav: Wrench, review: Star, stock: Package,
};
const HEADING: Record<Bucket, string> = { late: "En retard", today: "Aujourd'hui", soon: "Bientôt" };

/** a to-do row: what and who on the left, when on the right, a call and WhatsApp when there is a number */
type Row = Task & { when: string; hook: Record<string, string> };

/**
 * Today (CON-40): one ranked list of what waits on the atelier (late, due today, soon), with a
 * call and a WhatsApp button on the rows about a client, and above it the day's agenda (visits
 * and deliveries, in order). It replaces nine cards of equal weight.
 */
export default async function Today({ searchParams }: { searchParams: Promise<{ refuse?: string }> }) {
  const me = await requireCan("team");
  const { refuse } = await searchParams;
  const sb = await supabaseServer();
  const now = new Date();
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
  const [{ data: shopNew }, { data: shopReady }, { count: shopLeads }, { data: sav, count: savOpen }] = await Promise.all([
    sb.from("shop_orders").select("ref, created_at, customer_name, phone, total, status, has_estimate").in("status", ["new", "confirmed"]).order("created_at", { ascending: false }).limit(SHOWN),
    sb.from("shop_orders").select("ref, customer_name, city, updated_at").eq("status", "ready").order("updated_at", { ascending: false }).limit(SHOWN),
    sb.from("leads").select("id", { count: "exact", head: true }).eq("handled", false),
    sb.from("aftersales_cases").select("number, kind, status, created_at, orders(clients(name, phone))", { count: "exact" }).in("status", ["open", "in_progress"]).order("created_at").limit(SHOWN),
  ]);

  // until this person has a device for alerts, a hint to turn them on
  const pushOn = !!pushSender();
  const hasDevice = pushOn && ((await (await supabaseServer()).from("push_subscriptions").select("id", { count: "exact", head: true })).count ?? 0) > 0;

  // ---- the to-do list: every source becomes a task, then one ranking decides the order
  const day1 = (d: string) => `${formatDay(d)}`;
  const rows: Row[] = [
    ...(waiting ?? []).map((r): Row => ({
      key: `r-${r.number}`, kind: "request", who: r.client_name ?? r.number!, href: `/admin/requests/${r.number}`,
      what: `Répondre à la demande ${r.number}, ${SOURCE[r.source as Source]}${r.city ? `, ${r.city}` : ""}`,
      at: r.created_at, late: isLate(r.created_at!, now), phone: r.client_phone, when: `attend depuis ${waited(r.created_at!, now)}`,
      hook: { "data-today-request": r.number! },
    })),
    ...due.map((r): Row => ({
      key: `c-${r.id}`, kind: "callback", who: r.requests!.clients?.name ?? r.requests!.number, href: `/admin/requests/${r.requests!.number}`,
      what: r.body ? `Rappeler : ${r.body}` : `Rappeler pour ${r.requests!.number}`,
      at: r.remind_at, late: r.remind_at! < now.toISOString(), phone: r.requests!.clients?.phone, when: hour(r.remind_at!),
      hook: { "data-callback": r.requests!.number },
    })),
    ...toFollow.map((q): Row => ({
      key: `q-${q.number}`, kind: "quote", who: q.clients?.name ?? q.number, href: `/admin/quotes/${q.number}`,
      what: `Relancer le devis ${q.number}, ${formatMAD(q.total_c)}`,
      at: q.sent_at, late: false, phone: q.clients?.phone, when: `envoyé le ${day1(todayLocal(new Date(q.sent_at!)))}`,
      hook: { "data-follow-quote": q.number },
    })),
    ...(shopNew ?? []).map((o): Row => ({
      key: `s-${o.ref}`, kind: "shop", who: o.customer_name, href: `/admin/commandes/${o.ref}`,
      what: `${o.status === "new" ? "Confirmer" : "Préparer"} la commande ${o.ref}, ${mad(o.total)}${o.has_estimate ? ", prix à confirmer" : ""}`,
      at: o.created_at, late: o.status === "new" && isLate(o.created_at, now), phone: o.phone, when: SHOP_STATUS[o.status].label,
      hook: { "data-today-shop-order": o.ref },
    })),
    ...(shopReady ?? []).map((o): Row => ({
      key: `sr-${o.ref}`, kind: "delivery", who: o.customer_name, href: `/admin/commandes/${o.ref}`,
      what: `Livrer la commande ${o.ref}${o.city ? `, ${o.city}` : ""}`, at: null, late: false, when: "Prête", hook: {},
    })),
    ...(shopLeads ? [{
      key: "leads", kind: "shop" as const, who: `${shopLeads} demande${shopLeads > 1 ? "s" : ""} boutique`, href: "/admin/requests?kind=lead",
      what: "Photos, messages et commandes non terminées", at: null, late: false, when: "", hook: { "data-today-leads": String(shopLeads) },
    }] : []),
    ...g.late.map((d): Row => ({
      key: `d-${d.id}`, kind: "delivery", who: d.client_name, href: `/admin/orders/${d.number}?tab=livraison#livraison`,
      what: `Livraison ${d.number} pas encore faite`, at: null, late: true, when: `prévue le ${day1(d.planned_on!)}`,
      hook: { "data-today-delivery": d.number },
    })),
    ...g.tomorrow.map((d): Row => ({
      key: `d-${d.id}`, kind: "delivery", who: d.client_name, href: `/admin/orders/${d.number}?tab=livraison#livraison`,
      what: `Préparer la livraison ${d.number}${d.install ? ", avec pose" : ""}`,
      at: dayEnd.toISOString(), late: false, when: `demain${isSlot(d.slot) ? `, ${SLOT_LABEL[d.slot].toLowerCase()}` : ""}`,
      hook: { "data-today-delivery": d.number },
    })),
    ...(sav ?? []).map((k): Row => ({
      key: `k-${k.number}`, kind: "sav", who: k.orders?.clients?.name ?? k.number, href: `/admin/sav/${k.number}`,
      what: `${CASE_KIND[k.kind as CaseKind]}, ${CASE_STATUS[k.status as CaseStatus].toLowerCase()}`,
      at: k.created_at, late: now.getTime() - new Date(k.created_at).getTime() > 7 * 86_400_000, phone: k.orders?.clients?.phone,
      when: `ouvert le ${day1(k.created_at.slice(0, 10))}`, hook: {},
    })),
    ...(fresh ?? []).map((r): Row => ({
      key: `v-${r.id}`, kind: "review", who: r.clients?.name ?? "Client", href: "/admin/reviews",
      what: `Lire l'avis sur ${r.orders?.number ?? "une commande"}, ${r.stars} sur 5`, at: r.created_at, late: false, when: "★".repeat(r.stars),
      hook: { "data-today-review": r.orders?.number ?? "" },
    })),
    ...(low ?? []).map((m): Row => ({
      key: `m-${m.id}`, kind: "stock", who: m.name, href: `/admin/stock/${m.id}`,
      what: `Racheter : ${qtyLabel(Number(m.available), m.unit as Unit)} libre, minimum ${qtyLabel(Number(m.min_qty), m.unit as Unit)}`,
      at: null, late: false, when: "", hook: { "data-low-item": "" },
    })),
  ];
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const groups = rankTasks(rows, now, dayEnd).map((gr) => ({ ...gr, rows: gr.tasks.map((t) => byKey.get(t.key)!) }));
  const more = (count ?? 0) - (waiting?.length ?? 0);

  // ---- the day's agenda: visits and today's trips, in order of time
  const SLOT_AT = { morning: "09:00", afternoon: "14:00", evening: "18:00" } as const;
  const agenda = [
    ...(visits ?? []).map((a) => ({
      key: a.id!, at: a.starts_at!, I: a.kind === "measure" ? Ruler : Store,
      time: a.status === "planned" ? hour(a.starts_at!) : visitLabel(a.status as VisitStatus, a.kind as Kind),
      who: a.client_name ?? "", what: [KIND_LABEL[a.kind as Kind], a.kind === "measure" ? [a.address, a.city].filter(Boolean).join(", ") : "", a.staff_id ? names.get(a.staff_id) ?? "ancien membre" : ""].filter(Boolean).join(" · "),
      href: a.request_number ? `/admin/requests/${a.request_number}#visite` : `/admin/clients/${a.client_id}#visite`,
      hook: { "data-today-visit": a.kind! },
    })),
    ...g.today.map((d) => ({
      key: d.id, at: (localToUtc(`${day}T${isSlot(d.slot) ? SLOT_AT[d.slot] : "12:00"}`) ?? now).toISOString(), I: Truck,
      time: d.status === "out" ? deliveryLabel(d.status, d.mode) : isSlot(d.slot) ? SLOT_LABEL[d.slot] : "Dans la journée",
      who: d.client_name, what: [d.mode === "courier" ? d.courier : "Camionnette", d.install ? "avec pose" : "", d.city ?? d.client_city ?? ""].filter(Boolean).join(" · "),
      href: `/admin/orders/${d.number}?tab=livraison#livraison`, hook: { "data-today-delivery": d.number },
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const total = rows.length + Math.max(0, more);
  const lateCount = groups.find((x) => x.bucket === "late")?.rows.length ?? 0;

  return (
    <>
      {refuse && <Alert kind="bad">Votre rôle n’ouvre pas cette page. Demandez au propriétaire si vous en avez besoin.</Alert>}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Bonjour {me.name.split(" ")[0]}</h1>
          <p className="mt-1 text-[var(--color-text-secondary)]" data-today>
            {today()}
            <span className="sr-only">, </span>
            <span className="ms-2" aria-live="polite">
              {total === 0 ? "· rien ne vous attend" : `· ${total} chose${total > 1 ? "s" : ""} à faire${lateCount ? `, dont ${lateCount} en retard` : ""}`}
            </span>
          </p>
        </div>
        {can(me.role, "reports.read") && (
          <Link className="btn btn-quiet btn-small" href="/admin/dashboard" data-dashboard-link>
            <BarChart3 aria-hidden="true" strokeWidth={1.75} />Tableau de bord
          </Link>
        )}
      </header>

      {pushOn && !hasDevice && (
        <p className="card hint" data-push-hint>
          <Bell aria-hidden="true" strokeWidth={1.75} />
          <span>Recevez les nouvelles demandes sur votre téléphone. <Link className="link" href="/admin/notifications">Activer les notifications</Link></span>
        </p>
      )}

      <section aria-labelledby="t-agenda" data-today-visits={visits?.length ?? 0} data-today-deliveries={g.today.length}>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 id="t-agenda" className="text-base font-semibold">Agenda du jour</h2>
          <Link className="link inline-flex min-h-11 items-center" href="/admin/calendar" data-to-calendar>Agenda de la semaine</Link>
        </div>
        {agenda.length ? (
          <ol className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
            {agenda.map((a) => (
              <li key={a.key} className="w-64 shrink-0 snap-start">
                <Link href={a.href} {...a.hook}
                  className="flex h-full min-h-16 gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)] p-3 transition-colors hover:border-[var(--color-border-emphasized)] focus-visible:outline-2 focus-visible:outline-offset-2">
                  <a.I aria-hidden="true" strokeWidth={1.75} size={18} className="mt-0.5 shrink-0 text-[var(--color-icon-secondary)]" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold tabular-nums">{a.time}</span>
                    <span className="block truncate">{a.who}</span>
                    <span className="block truncate text-sm text-[var(--color-text-secondary)]">{a.what}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="flex items-center gap-2 text-[var(--color-text-secondary)]">
            <CalendarDays aria-hidden="true" strokeWidth={1.75} size={18} />
            Aucun rendez-vous ni livraison aujourd&apos;hui.
          </p>
        )}
      </section>

      <section aria-labelledby="t-todo" data-unanswered-card={count ?? 0} {...(savOpen ? { "data-sav-open": savOpen } : {})}>
        <h2 id="t-todo" className="sr-only">À faire</h2>
        {groups.length === 0 ? (
          <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-[var(--color-border)] px-6 py-10 text-center">
            <Inbox aria-hidden="true" strokeWidth={1.5} size={28} className="text-[var(--color-icon-secondary)]" />
            <p className="font-semibold">Rien ne vous attend.</p>
            <p className="text-[var(--color-text-secondary)]">Les nouvelles demandes et les rappels apparaîtront ici.</p>
            <Link className="link inline-flex min-h-11 items-center" href="/admin/requests">Ouvrir la boîte de réception</Link>
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
            {groups.map((gr) => (
              <div key={gr.bucket} data-bucket={gr.bucket}>
                <h3 className={`mb-1 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide ${gr.bucket === "late" ? "text-[var(--color-text-error)]" : "text-[var(--color-text-secondary)]"}`}>
                  {HEADING[gr.bucket]}
                  <span className="rounded-full bg-[var(--color-background-muted)] px-2 text-xs leading-5 tabular-nums text-[var(--color-text-primary)]">{gr.rows.length}</span>
                </h3>
                <ul data-stagger className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)]">
                  {gr.rows.map((r) => <TodoRow key={r.key} r={r} />)}
                </ul>
              </div>
            ))}
            {more > 0 && (
              <Link className="link inline-flex min-h-11 items-center" href="/admin/requests?tab=new">
                Et {more} autre{more > 1 ? "s" : ""} demande{more > 1 ? "s" : ""} sans réponse dans la boîte de réception
              </Link>
            )}
          </div>
        )}
      </section>

      <RemindersCard rows={toRemind} atelier={business.name} place={place} />
    </>
  );
}

function TodoRow({ r }: { r: Row }) {
  const I = ICON[r.kind];
  const e164 = r.phone ? toE164(r.phone) : null;
  const act = "flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--color-icon-secondary)] transition hover:bg-[var(--color-overlay-hover)] hover:text-[var(--color-icon-primary)] active:scale-95";
  return (
    <li className="flex items-center gap-1 pe-2">
      <Link href={r.href} {...r.hook}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:-outline-offset-2">
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${r.late ? "bg-[var(--color-error-muted)] text-[var(--color-icon-error)]" : "bg-[var(--color-background-muted)] text-[var(--color-icon-secondary)]"}`}>
          <I aria-hidden="true" strokeWidth={1.75} size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{r.who}</span>
          <span className="block truncate text-sm text-[var(--color-text-secondary)]">{r.what}</span>
        </span>
        {r.when && (
          <span className={`hidden shrink-0 text-sm tabular-nums sm:block ${r.late ? "font-semibold text-[var(--color-text-error)]" : "text-[var(--color-text-secondary)]"}`}>
            {r.when}
          </span>
        )}
      </Link>
      {e164 && (
        <>
          <a className={act} href={`tel:${e164}`} aria-label={`Appeler ${r.who}`} data-quick="call">
            <Phone aria-hidden="true" strokeWidth={1.75} size={18} />
          </a>
          <a className={act} href={`https://wa.me/${waDigits(e164)}`} target="_blank" rel="noopener" aria-label={`WhatsApp à ${r.who}`} data-quick="wa">
            <MessageCircle aria-hidden="true" strokeWidth={1.75} size={18} />
          </a>
        </>
      )}
    </li>
  );
}
