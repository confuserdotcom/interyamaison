import { BarChart3, Bell, CalendarDays, ChevronRight, FileText, Inbox, LogOut, PhoneCall, Ruler, ShoppingBag, Store, Truck } from "lucide-react";
import Link from "next/link";
import { CASE_KIND, CASE_STATUS, type CaseKind, type CaseStatus, casePill } from "@/lib/aftersales/labels";
import { TZ, formatDateTime, formatDay, localToUtc, todayLocal } from "@/lib/admin/time";
import { SLOT_LABEL, type DeliveryStatus, type Mode, deliveryLabel, groupDeliveries, isSlot } from "@/lib/deliveries/plan";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { emailSender } from "@/lib/integrations/email";
import { pushSender } from "@/lib/integrations/push";
import { formatMAD } from "@/lib/money";
import { ORDER_STATUS as SHOP_STATUS } from "@/lib/admin/orders";
import { mad } from "@/lib/shop/order";
import { SOURCE, type Source, isLate, waited } from "@/lib/requests/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { KIND_LABEL, type Kind, addDays, visitLabel, type VisitStatus } from "@/lib/visits/plan";
import { getBusiness } from "@/lib/businessFacts";
import { Alert } from "../Alert";
import { RemindersCard, type Todo } from "./reminders/RemindersCard";
import { signOut } from "./signout/actions";
import { type Unit, qtyLabel } from "@/lib/stock/bom";

export const metadata = { title: "Aujourd'hui" };

const today = () => {
  const s = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return s[0].toUpperCase() + s.slice(1);
};

const SHOWN = 8;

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
    sb.from("request_list").select("number, client_name, source, created_at, city", { count: "exact" })
      .eq("status", "new").is("first_reply_at", null).order("created_at").limit(SHOWN),
    sb.from("request_events").select("id, at, remind_at, body, request_id, requests(number, status, clients(name))")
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
    sb.from("quotes").select("number, sent_at, valid_until, request_id, total_c, clients(name, email, demo)")
      .eq("status", "sent").gte("sent_at", monthAgo).order("sent_at").limit(60),
    sb.from("reviews").select("id, stars, created_at, orders(number), clients(name)").eq("status", "new").order("created_at", { ascending: false }).limit(SHOWN + 1),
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
  const soonTrips = [...g.late, ...g.today, ...g.tomorrow];
  // a call back is done once someone answered the client again after it was set
  const ids = [...new Set((reminders ?? []).map((r) => r.request_id))];
  const { data: later } = ids.length
    ? await sb.from("request_events").select("request_id, at").in("request_id", ids).in("kind", ["whatsapp", "call", "email"])
    : { data: [] };
  const due = (reminders ?? []).filter((r) =>
    r.requests && !["lost", "spam", "quoted"].includes(r.requests.status) &&
    !(later ?? []).some((l) => l.request_id === r.request_id && l.at > r.at));

  // the web shop: checkout orders to confirm, pieces ready to go, leads to handle
  const [{ data: shopNew }, { data: shopReady }, { count: shopLeads }, { data: sav, count: savOpen }] = await Promise.all([
    sb.from("shop_orders").select("ref, created_at, customer_name, total, status, has_estimate").in("status", ["new", "confirmed"]).order("created_at", { ascending: false }).limit(SHOWN),
    sb.from("shop_orders").select("ref, customer_name, city").eq("status", "ready").order("updated_at", { ascending: false }).limit(SHOWN),
    sb.from("leads").select("id", { count: "exact", head: true }).eq("handled", false),
    sb.from("aftersales_cases").select("number, kind, status, created_at, orders(clients(name))", { count: "exact" }).in("status", ["open", "in_progress"]).order("created_at").limit(SHOWN),
  ]);

  // until this person has a device for alerts, a hint to turn them on
  const pushOn = !!pushSender();
  const hasDevice = pushOn && ((await (await supabaseServer()).from("push_subscriptions").select("id", { count: "exact", head: true })).count ?? 0) > 0;

  return (
    <>
      {refuse && <Alert kind="bad">Votre rôle n’ouvre pas cette page. Demandez au propriétaire si vous en avez besoin.</Alert>}
      <header className="page-head">
        <div>
          <h1>Bonjour {me.name.split(" ")[0]}</h1>
          <p className="meta" data-today>{today()}</p>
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

      <section className="card" aria-labelledby="t-req" data-unanswered-card={count ?? 0}>
        <div className="card-head">
          <h2 id="t-req">Demandes sans réponse{count ? <span className="count">{count}</span> : null}</h2>
          {!!count && <Link className="link" href="/admin/requests?tab=new">Tout voir</Link>}
        </div>
        {waiting?.length ? (
          <ul className="today-list">
            {waiting.map((r) => (
              <li key={r.number}>
                <Link href={`/admin/requests/${r.number}`} className="today-row" data-today-request={r.number}>
                  <span className="who">
                    <strong>{r.client_name}</strong>
                    <span className="meta">{r.number}, {SOURCE[r.source as Source]}{r.city ? `, ${r.city}` : ""}</span>
                  </span>
                  <span className={isLate(r.created_at!, now) ? "age late" : "age"}>{waited(r.created_at!, now)}</span>
                  <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">
            <Inbox aria-hidden="true" strokeWidth={1.75} />
            <span>Toutes les demandes ont une réponse.</span>
          </p>
        )}
      </section>

      {toFollow.length > 0 && (
        <section className="card" aria-labelledby="t-follow" data-follow-card={toFollow.length}>
          <h2 id="t-follow">Devis à relancer<span className="count">{toFollow.length}</span></h2>
          <p className="meta">Sans réponse depuis {follow?.wait ?? 3} jours ou plus. Un message WhatsApp tout prêt est sur la page du devis.</p>
          <ul className="today-list">
            {toFollow.slice(0, SHOWN).map((q) => (
              <li key={q.number}>
                <Link href={`/admin/quotes/${q.number}`} className="today-row" data-follow-quote={q.number}>
                  <span className="who">
                    <strong>{q.clients?.name}</strong>
                    <span className="meta">{q.number}, {formatMAD(q.total_c)}</span>
                  </span>
                  <span className="age"><FileText aria-hidden="true" className="inline-icon" />{formatDay(todayLocal(new Date(q.sent_at!)))}</span>
                  <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <RemindersCard rows={toRemind} atelier={business.name} place={place} />

      {(fresh?.length ?? 0) > 0 && (
        <section className="card" aria-labelledby="t-reviews" data-reviews-card={fresh!.length}>
          <div className="card-head">
            <h2 id="t-reviews">Avis à lire<span className="count">{fresh!.length > SHOWN ? `${SHOWN}+` : fresh!.length}</span></h2>
            <Link className="link" href="/admin/reviews">Tout voir</Link>
          </div>
          <ul className="today-list">
            {fresh!.slice(0, SHOWN).map((r) => (
              <li key={r.id}>
                <Link href="/admin/reviews" className="today-row" data-today-review={r.orders?.number}>
                  <span className="who">
                    <strong>{r.clients?.name}</strong>
                    <span className="meta">{r.orders?.number}</span>
                  </span>
                  <span className="age"><span className="stars-ink" aria-label={`${r.stars} sur 5`}>{"★".repeat(r.stars)}</span></span>
                  <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {due.length > 0 && (
        <section className="card" aria-labelledby="t-calls">
          <h2 id="t-calls">À rappeler</h2>
          <ul className="today-list">
            {due.map((r) => (
              <li key={r.id}>
                <Link href={`/admin/requests/${r.requests!.number}`} className="today-row" data-callback={r.requests!.number}>
                  <span className="who">
                    <strong>{r.requests!.clients?.name}</strong>
                    <span className="meta">{r.body ?? r.requests!.number}</span>
                  </span>
                  <span className={r.remind_at! < now.toISOString() ? "age late" : "age"}>
                    <PhoneCall aria-hidden="true" className="inline-icon" />{formatDateTime(r.remind_at!).slice(0, 16)}
                  </span>
                  <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card" aria-labelledby="t-del" data-today-deliveries={soonTrips.length}>
        <div className="card-head">
          <h2 id="t-del">Livraisons d&apos;aujourd&apos;hui et de demain{soonTrips.length ? <span className="count">{soonTrips.length}</span> : null}</h2>
          <Link className="link" href="/admin/deliveries">Tout voir</Link>
        </div>
        {soonTrips.length ? (
          <ul className="today-list">
            {soonTrips.map((d) => {
              const late = !!d.planned_on && d.planned_on < day;
              return (
                <li key={d.id}>
                  <Link href={`/admin/orders/${d.number}#livraison`} className="today-row" data-today-delivery={d.number}>
                    <span className="who">
                      <strong>{d.client_name}</strong>
                      <span className="meta">
                        {d.mode === "courier" ? d.courier : "Camionnette"}{d.install ? ", avec pose" : ""}{(d.city ?? d.client_city) ? `, ${d.city ?? d.client_city}` : ""}
                      </span>
                    </span>
                    <span className={late ? "age late" : "age"}>
                      {late ? `Prévue le ${formatDay(d.planned_on!)}`
                        : d.status === "out" ? deliveryLabel(d.status, d.mode)
                        : `${d.planned_on === day ? "Aujourd'hui" : "Demain"}${isSlot(d.slot) ? `, ${SLOT_LABEL[d.slot].toLowerCase()}` : ""}`}
                    </span>
                    <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="empty">
            <Truck aria-hidden="true" strokeWidth={1.75} />
            <span>Aucune livraison prévue aujourd&apos;hui ni demain.</span>
          </p>
        )}
      </section>
      <section className="card" aria-labelledby="t-visits" data-today-visits={visits?.length ?? 0}>
        <div className="card-head">
          <h2 id="t-visits">Rendez-vous d&apos;aujourd&apos;hui{visits?.length ? <span className="count">{visits.length}</span> : null}</h2>
          <Link className="link" href="/admin/calendar" data-to-calendar>Agenda de la semaine</Link>
        </div>
        {visits?.length ? (
          <ul className="today-list">
            {visits.map((a) => {
              const Icon = a.kind === "measure" ? Ruler : Store;
              return (
                <li key={a.id}>
                  <Link href={a.request_number ? `/admin/requests/${a.request_number}#visite` : `/admin/clients/${a.client_id}#visite`} className="today-row" data-today-visit={a.kind}>
                    <span className="who">
                      <strong>{a.client_name}</strong>
                      <span className="meta">
                        {KIND_LABEL[a.kind as Kind]}{a.kind === "measure" && (a.address || a.city) ? `, ${[a.address, a.city].filter(Boolean).join(", ")}` : ""}{a.staff_id ? `, ${names.get(a.staff_id) ?? "ancien membre"}` : ""}
                      </span>
                    </span>
                    <span className="age">
                      <Icon aria-hidden="true" className="inline-icon" />{a.status === "planned" ? hour(a.starts_at!) : visitLabel(a.status as VisitStatus, a.kind as Kind)}
                    </span>
                    <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="empty">
            <CalendarDays aria-hidden="true" strokeWidth={1.75} />
            <span>Aucune prise de mesures ni rendez-vous au showroom aujourd&apos;hui.</span>
          </p>
        )}
      </section>
      <section className="card" aria-labelledby="t-shop" data-today-shop={shopNew?.length ?? 0}>
        <div className="card-head">
          <h2 id="t-shop">Commandes boutique à confirmer{shopNew?.length ? <span className="count">{shopNew.length}</span> : null}</h2>
          <Link className="link" href="/admin/commandes">Tout voir</Link>
        </div>
        {shopNew?.length ? (
          <ul className="today-list">
            {shopNew.map((o) => (
              <li key={o.ref}>
                <Link href={`/admin/commandes/${o.ref}`} className="today-row" data-today-shop-order={o.ref}>
                  <span className="who">
                    <strong>{o.customer_name}</strong>
                    <span className="meta">{o.ref}, {mad(o.total)}{o.has_estimate ? ", prix à confirmer" : ""}</span>
                  </span>
                  <span className="age">{SHOP_STATUS[o.status].label}</span>
                  <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">
            <ShoppingBag aria-hidden="true" strokeWidth={1.75} />
            <span>Aucune commande boutique en attente. Les commandes passées en ligne arrivent ici.</span>
          </p>
        )}
        {!!shopReady?.length && (
          <p className="meta">Prêtes à livrer : {shopReady.map((o, i) => <span key={o.ref}>{i ? ", " : ""}<Link className="link" href={`/admin/commandes/${o.ref}`}>{o.ref}</Link> ({o.customer_name}{o.city ? `, ${o.city}` : ""})</span>)}</p>
        )}
        <p><Link className="link" href="/admin/demandes">{shopLeads ? `${shopLeads} demande${shopLeads > 1 ? "s" : ""} boutique à traiter (photos, messages, commandes non terminées)` : "Aucune demande boutique à traiter"}</Link></p>
      </section>

      {!!savOpen && (
        <section className="card" aria-labelledby="t-sav" data-sav-open={savOpen}>
          <div className="card-head">
            <h2 id="t-sav">Service après-vente<span className="count">{savOpen}</span></h2>
            <Link className="link" href="/admin/sav">Tout voir</Link>
          </div>
          <ul className="today-list">
            {(sav ?? []).map((k) => (
              <li key={k.number}>
                <Link href={`/admin/sav/${k.number}`} className="today-row">
                  <span className="who">
                    <strong>{k.orders?.clients?.name ?? k.number}</strong>
                    <span className="meta">{CASE_KIND[k.kind as CaseKind]}, ouvert le {formatDay(k.created_at.slice(0, 10))}</span>
                  </span>
                  <span className={casePill(k.status as CaseStatus)}>{CASE_STATUS[k.status as CaseStatus]}</span>
                  <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(low ?? []).length > 0 && (
        <section className="card" aria-labelledby="t-stock" data-low-stock={low!.length}>
          <div className="card-head">
            <h2 id="t-stock">Stock bas<span className="count">{low!.length}</span></h2>
            <Link className="link" href="/admin/stock">Voir le stock</Link>
          </div>
          <ul className="today-list">
            {low!.map((m) => (
              <li key={m.id}>
                <Link href={`/admin/stock/${m.id}`} className="today-row" data-low-item>
                  <span className="who">
                    <strong>{m.name}</strong>
                    <span className="meta">{qtyLabel(Number(m.available), m.unit as Unit)} libre, minimum {qtyLabel(Number(m.min_qty), m.unit as Unit)}</span>
                  </span>
                  <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form action={signOut} className="only-phone">
        <button className="btn btn-quiet btn-block">
          <LogOut aria-hidden="true" strokeWidth={1.75} />
          Se déconnecter
        </button>
      </form>
    </>
  );
}
