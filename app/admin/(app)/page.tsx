import { type T, LOCALE } from "@/lib/admin/i18n";
import { adminT } from "@/lib/admin/lang-server";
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
import { fr } from "@/lib/admin/i18n/core";
import { SOURCE, type Source, isLate, waited } from "@/lib/requests/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { KIND_LABEL, type Kind, addDays, visitLabel, type VisitStatus } from "@/lib/visits/plan";
import { getBusiness } from "@/lib/businessFacts";
import { Alert } from "../Alert";
import { RemindersCard, type Todo } from "./reminders/RemindersCard";
import { GuideCard } from "./GuideCard";
import { factsFor, guideFor, parseOnboarding } from "@/lib/admin/guide";
import { readGuideFacts } from "@/lib/admin/guideFacts";
import { type Unit, qtyLabel } from "@/lib/stock/bom";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Aujourd'hui") };
}

const today = (t: T) => {
  const s = new Intl.DateTimeFormat(LOCALE[t.lang], { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return s[0].toUpperCase() + s.slice(1);
};

/** unanswered requests shown on Today; the rest are one click away in the Inbox */
const SHOWN = 8;

const ICON: Record<TaskKind, LucideIcon> = {
  request: Inbox, callback: PhoneCall, quote: FileText, shop: ShoppingBag, delivery: Truck, sav: Wrench, review: Star, stock: Package,
};
// shown through t()
const HEADING: Record<Bucket, string> = { late: fr("En retard"), today: fr("Aujourd'hui"), soon: fr("Bientôt") };

/** a to-do row: what and who on the left, when on the right, a call and WhatsApp when there is a number */
type Row = Task & { when: string; hook: Record<string, string> };

/**
 * Today (CON-40): one ranked list of what waits on the atelier (late, due today, soon), with a
 * call and a WhatsApp button on the rows about a client, and above it the day's agenda (visits
 * and deliveries, in order). It replaces nine cards of equal weight.
 */
export default async function Today({ searchParams }: { searchParams: Promise<{ refuse?: string }> }) {
  const t = await adminT();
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
  const [{ data: shopNew }, { data: shopReady }, { count: shopLeads }, { data: sav, count: savOpen }, { data: receipts }] = await Promise.all([
    sb.from("shop_orders").select("ref, created_at, customer_name, phone, total_c, status, has_estimate").in("status", ["new", "confirmed"]).order("created_at", { ascending: false }).limit(SHOWN),
    sb.from("shop_orders").select("ref, customer_name, city, updated_at").eq("status", "ready").order("updated_at", { ascending: false }).limit(SHOWN),
    sb.from("leads").select("id", { count: "exact", head: true }).eq("handled", false),
    sb.from("aftersales_cases").select("number, kind, status, created_at, orders(clients(name, phone))", { count: "exact" }).in("status", ["open", "in_progress"]).order("created_at").limit(SHOWN),
    sb.from("shop_receipts").select("id, created_at, expected_c, shop_orders!inner(ref, customer_name, phone, status)").eq("status", "waiting").neq("shop_orders.status", "cancelled").order("created_at").limit(SHOWN),
  ]);

  // until this person has a device for alerts, a hint to turn them on
  const pushOn = !!pushSender();
  const hasDevice = pushOn && ((await (await supabaseServer()).from("push_subscriptions").select("id", { count: "exact", head: true })).count ?? 0) > 0;

  // the set-up guide (CON-310), until the person hides it; "*" so a database without the column yet still answers
  const { data: prefRow } = await sb.from("admin_prefs").select("*").eq("user_id", me.id).maybeSingle();
  const onboarding = parseOnboarding((prefRow as { onboarding?: unknown } | null)?.onboarding);
  const guideHidden = onboarding.guideHidden;
  const guide = guideHidden ? null : guideFor(me.role, await readGuideFacts(sb, factsFor(me.role)));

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
  const agenda = [
    ...(visits ?? []).map((a) => ({
      key: a.id!, at: a.starts_at!, I: a.kind === "measure" ? Ruler : Store,
      time: a.status === "planned" ? hour(a.starts_at!) : t(visitLabel(a.status as VisitStatus, a.kind as Kind)),
      who: a.client_name ?? "", what: [t(KIND_LABEL[a.kind as Kind]), a.kind === "measure" ? [a.address, a.city].filter(Boolean).join(", ") : "", a.staff_id ? names.get(a.staff_id) ?? t("ancien membre") : ""].filter(Boolean).join(" · "),
      href: a.request_number ? `/admin/requests/${a.request_number}#visite` : `/admin/clients/${a.client_id}#visite`,
      hook: { "data-today-visit": a.kind! },
    })),
    ...g.today.map((d) => ({
      key: d.id, at: (localToUtc(`${day}T${isSlot(d.slot) ? SLOT_AT[d.slot] : "12:00"}`) ?? now).toISOString(), I: Truck,
      time: d.status === "out" ? t(deliveryLabel(d.status, d.mode)) : isSlot(d.slot) ? t(SLOT_LABEL[d.slot]) : t("Dans la journée"),
      who: d.client_name, what: [d.mode === "courier" ? d.courier : t("Camionnette"), d.install ? t("avec pose") : "", d.city ?? d.client_city ?? ""].filter(Boolean).join(" · "),
      href: `/admin/orders/${d.number}?tab=livraison#livraison`, hook: { "data-today-delivery": d.number },
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const total = rows.length + Math.max(0, more);
  const lateCount = groups.find((x) => x.bucket === "late")?.rows.length ?? 0;

  return (
    <>
      {refuse && <Alert kind="bad">{t("Votre rôle n’ouvre pas cette page. Demandez au propriétaire si vous en avez besoin.")}</Alert>}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("Bonjour {name}", { name: me.name.split(" ")[0] })}</h1>
          <p className="mt-1 text-[var(--color-text-secondary)]" data-today>
            {today(t)}
            <span className="sr-only">, </span>
            <span className="ms-2" aria-live="polite">
              {total === 0 ? t("· rien ne vous attend")
                : lateCount ? t.n(total, "· {n} chose à faire, dont {late} en retard", "· {n} choses à faire, dont {late} en retard", { late: lateCount })
                : t.n(total, "· {n} chose à faire", "· {n} choses à faire")}
            </span>
          </p>
        </div>
        {can(me.role, "reports.read") && (
          <Link className="btn btn-quiet btn-small" href="/admin/dashboard" data-dashboard-link>
            <BarChart3 aria-hidden="true" strokeWidth={1.75} />{t("Tableau de bord")}
          </Link>
        )}
      </header>

      {guide && <GuideCard guide={guide} toured={onboarding.seen.includes("tour:journee")} />}

      {pushOn && !hasDevice && (
        <p className="card hint" data-push-hint>
          <Bell aria-hidden="true" strokeWidth={1.75} />
          <span>{t("Recevez les nouvelles demandes sur votre téléphone.")} <Link className="link" href="/admin/notifications">{t("Activer les notifications")}</Link></span>
        </p>
      )}

      <section aria-labelledby="t-agenda" data-today-visits={visits?.length ?? 0} data-today-deliveries={g.today.length}>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 id="t-agenda" className="text-base font-semibold">{t("Agenda du jour")}</h2>
          <Link className="link inline-flex min-h-11 items-center" href="/admin/calendar" data-to-calendar>{t("Agenda de la semaine")}</Link>
        </div>
        {agenda.length ? (
          <ol className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
            {agenda.map((a) => (
              <li key={a.key} className="w-64 shrink-0 snap-start">
                <Link href={a.href} {...a.hook}
                  className="flex h-full min-h-16 gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)] p-3 transition-colors hover:border-[var(--color-border-emphasized)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2">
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
            {t("Aucun rendez-vous ni livraison aujourd'hui.")}
          </p>
        )}
      </section>

      <section aria-labelledby="t-todo" data-unanswered-card={count ?? 0} {...(savOpen ? { "data-sav-open": savOpen } : {})}>
        <h2 id="t-todo" className="sr-only">{t("À faire")}</h2>
        {groups.length === 0 ? (
          <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-[var(--color-border)] px-6 py-10 text-center">
            <Inbox aria-hidden="true" strokeWidth={1.5} size={28} className="text-[var(--color-icon-secondary)]" />
            <p className="font-semibold">{t("Rien ne vous attend.")}</p>
            <p className="text-[var(--color-text-secondary)]">{t("Les nouvelles demandes et les rappels apparaîtront ici.")}</p>
            <Link className="link inline-flex min-h-11 items-center" href="/admin/requests">{t("Ouvrir la boîte de réception")}</Link>
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
            {groups.map((gr) => (
              <div key={gr.bucket} data-bucket={gr.bucket}>
                <h3 className={`mb-1 flex items-center gap-2 text-sm font-semibold ${gr.bucket === "late" ? "text-[var(--color-text-error)]" : "text-[var(--color-text-secondary)]"}`}>
                  {t(HEADING[gr.bucket])}
                  <span className="rounded-full bg-[var(--color-background-muted)] px-2 text-xs leading-5 tabular-nums text-[var(--color-text-primary)]">{gr.rows.length}</span>
                </h3>
                <ul data-stagger className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)]">
                  {gr.rows.map((r) => <TodoRow key={r.key} r={r} t={t} />)}
                </ul>
              </div>
            ))}
            {more > 0 && (
              <Link className="link inline-flex min-h-11 items-center" href="/admin/requests?f=status:new">
                {t.n(more, "Et {n} autre demande sans réponse dans la boîte de réception", "Et {n} autres demandes sans réponse dans la boîte de réception")}
              </Link>
            )}
          </div>
        )}
      </section>

      <RemindersCard rows={toRemind} atelier={business.name} place={place} />
    </>
  );
}

function TodoRow({ r, t }: { r: Row; t: T }) {
  const I = ICON[r.kind];
  const e164 = r.phone ? toE164(r.phone) : null;
  const act = "flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--color-icon-secondary)] transition hover:bg-[var(--color-overlay-hover)] hover:text-[var(--color-icon-primary)] active:scale-95";
  return (
    <li className="flex items-center gap-1 pe-2">
      <Link href={r.href} {...r.hook}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2">
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${r.late ? "bg-[var(--color-error-muted)] text-[var(--color-icon-error)]" : "bg-[var(--color-background-muted)] text-[var(--color-icon-secondary)]"}`}>
          <I aria-hidden="true" strokeWidth={1.75} size={18} />
        </span>
        <span className="min-w-0 flex-1">
          {/* a phone wraps: cut off, the number of the request was the part that went missing */}
          <span className="block font-semibold max-sm:[overflow-wrap:anywhere] sm:truncate">{r.who}</span>
          <span className="block text-sm max-sm:[overflow-wrap:anywhere] sm:truncate text-[var(--color-text-secondary)]">{r.what}</span>
        </span>
        {r.when && (
          <span className={`hidden shrink-0 text-sm tabular-nums sm:block ${r.late ? "font-semibold text-[var(--color-text-error)]" : "text-[var(--color-text-secondary)]"}`}>
            {r.when}
          </span>
        )}
      </Link>
      {e164 && (
        <>
          <a className={act} href={`tel:${e164}`} aria-label={t("Appeler {who}", { who: r.who })} data-quick="call">
            <Phone aria-hidden="true" strokeWidth={1.75} size={18} />
          </a>
          <a className={act} href={`https://wa.me/${waDigits(e164)}`} target="_blank" rel="noopener" aria-label={t("WhatsApp à {who}", { who: r.who })} data-quick="wa">
            <MessageCircle aria-hidden="true" strokeWidth={1.75} size={18} />
          </a>
        </>
      )}
    </li>
  );
}
