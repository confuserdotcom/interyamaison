import { adminT } from "@/lib/admin/lang-server";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { Badge } from "@astryxdesign/core/Badge";
import { FirstRun, PageHeader, chipLook, chipRowLook, fieldLook, primaryLook, quietLook } from "@/components/admin/ui";
import { can } from "@/lib/admin/permissions/matrix";
import { TZ, localToUtc, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { SLOT_LABEL, isSlot } from "@/lib/deliveries/plan";
import { supabaseServer } from "@/lib/supabase/server";
import {
  CAL_LABEL, type CalItem, type CalKind, type Kind, SLOT_START, addDays, byDay, dayName, mondayOf, weekDays, weekLabel,
} from "@/lib/visits/plan";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Agenda") };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "10:30" in Oujda's time, and its minutes since midnight to sort the day */
function clock(iso: string): { hm: string; min: number } {
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  return { hm, min: Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)) };
}
const hm = (s: string) => s.replace(":", " h ");

/** each kind keeps its colour: a bar down the left of the item and its label */
const TINT: Record<CalKind, string> = {
  delivery: "border-l-[var(--color-icon-blue)] [--k:var(--color-icon-blue)]",
  install: "border-l-[var(--color-icon-purple)] [--k:var(--color-icon-purple)]",
  courier: "border-l-[var(--color-icon-teal)] [--k:var(--color-icon-teal)]",
  measure: "border-l-[var(--color-icon-green)] [--k:var(--color-icon-green)]",
  showroom: "border-l-[var(--color-icon-orange)] [--k:var(--color-icon-orange)]",
};

/**
 * The week ahead: deliveries, fittings, measure visits and showroom appointments, day by day.
 * A date field jumps to any week; "Ajouter un rendez-vous" books one for any client (CON-73).
 */
export default async function Calendar({ searchParams }: { searchParams: Promise<{ semaine?: string; qui?: string }> }) {
  const t = await adminT();
  const me = await requireCan("team");
  const { semaine = "", qui = "" } = await searchParams;
  const today = todayLocal();
  const monday = mondayOf(DAY.test(semaine) && !Number.isNaN(Date.parse(semaine)) ? semaine : today);
  const days = weekDays(monday);
  const next = addDays(monday, 7);
  const from = localToUtc(`${monday}T00:00`) ?? new Date(`${monday}T00:00:00Z`);
  const to = localToUtc(`${next}T00:00`) ?? new Date(`${next}T00:00:00Z`);

  const sb = await supabaseServer();
  // the artisan may not read the orders, which hold prices: the database hands them this list instead,
  // and the rows are plain, because an order's page would refuse them (CON-435)
  const opens = can(me.role, "sales.read");
  const trips = () => (opens ? sb.from("delivery_list") : sb.rpc("workshop_deliveries"));
  const [{ data: planned, error: e1 }, { data: visits, error: e2 }, { data: team }] = await Promise.all([
    trips().select("id, number, client_name, mode, status, planned_on, slot, city, client_city, driver_id, install, courier")
      .in("status", ["planned", "out", "delivered"]).gte("planned_on", monday).lt("planned_on", next),
    sb.from("appointment_list").select("id, kind, status, starts_at, minutes, address, city, staff_id, client_id, client_name, client_city, request_number")
      .neq("status", "cancelled").gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()),
    sb.from("profiles").select("id, full_name"),
  ]);
  const names = new Map((team ?? []).map((p) => [p.id, p.full_name]));

  const items: CalItem[] = [
    ...(planned ?? []).map((d): CalItem => {
      const van = d.mode === "van";
      const slot = isSlot(d.slot) ? d.slot : null;
      return {
        key: `d-${d.id}`, day: d.planned_on!, kind: !van ? "courier" : d.install ? "install" : "delivery",
        sort: !van ? 8 * 60 : slot ? SLOT_START[slot] : 24 * 60,
        when: !van ? t("Coursier") : slot ? t(SLOT_LABEL[slot]) : t("Heure à fixer"),
        who: d.client_name!, what: [d.number, !van ? d.courier : null, d.city ?? d.client_city].filter(Boolean).join(", "),
        href: `/admin/orders/${d.number}?tab=livraison#livraison`, done: d.status === "delivered", person: van ? d.driver_id : null,
      };
    }),
    ...(visits ?? []).map((a): CalItem => {
      const start = clock(a.starts_at!), end = clock(new Date(new Date(a.starts_at!).getTime() + a.minutes! * 60_000).toISOString());
      return {
        key: `a-${a.id}`, day: todayLocal(new Date(a.starts_at!)), kind: a.kind as Kind, sort: start.min,
        when: `${hm(start.hm)} – ${hm(end.hm)}`, who: a.client_name!,
        what: a.kind === "measure" ? [a.address, a.city].filter(Boolean).join(", ") : t("Au showroom"),
        href: a.request_number ? `/admin/requests/${a.request_number}#visite` : `/admin/clients/${a.client_id}#visite`,
        done: a.status === "done" || a.status === "missed", person: a.staff_id,
      };
    }),
  ];
  // nothing booked or planned ever, not only this week: the page says what it is for (CON-314)
  const fresh = !e1 && !e2 && items.length === 0 && (await Promise.all([
    (opens ? sb.from("delivery_list").select("id", { count: "exact", head: true }) : sb.rpc("workshop_deliveries", undefined, { count: "exact", head: true }))
      .in("status", ["planned", "out", "delivered"]),
    sb.from("appointment_list").select("id", { count: "exact", head: true }).neq("status", "cancelled"),
  ])).every((r) => !r.error && r.count === 0);
  const booker = can(me.role, "sales.write");
  const people = [...new Set(items.flatMap((i) => (i.person ? [i.person] : [])))]
    .map((id) => ({ id, name: names.get(id) ?? t("Ancien membre") })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  const shown = UUID.test(qui) ? items.filter((i) => i.person === qui) : items;
  const week = byDay(days, shown);
  const href = (w: string, who = qui) => `/admin/calendar?${new URLSearchParams({ ...(w !== mondayOf(today) ? { semaine: w } : {}), ...(who ? { qui: who } : {}) })}`.replace(/\?$/, "");

  return (
    <>
      <PageHeader
        title={t("Agenda")}
        subtitle={<span data-week={monday}>{t("Semaine du {week}", { week: weekLabel(monday, t.lang) })}{shown.length ? t.n(shown.length, ", {n} rendez-vous ou livraison", ", {n} rendez-vous et livraisons") : ""}</span>}
        primary={booker && !fresh ? (
          <Link className={primaryLook} href={`/admin/calendar/nouveau?semaine=${monday}`} data-visit-add>
            <Plus aria-hidden="true" size={16} strokeWidth={1.75} />{t("Ajouter un rendez-vous")}
          </Link>
        ) : undefined}
      />

      <div className="flex flex-wrap items-center gap-2 pb-4">
        <nav className="flex items-center gap-2" aria-label={t("Semaines")}>
          <Link className={quietLook} href={href(addDays(monday, -7))} data-week-prev aria-label={t("Semaine d'avant")}>
            <ChevronLeft aria-hidden="true" size={16} strokeWidth={1.75} /><span className="max-sm:sr-only">{t("Semaine d'avant")}</span>
          </Link>
          {monday !== mondayOf(today) && <Link className={quietLook} href={href(mondayOf(today))} data-week-now>{t("Cette semaine")}</Link>}
          <Link className={quietLook} href={href(next)} data-week-next aria-label={t("Semaine d'après")}>
            <span className="max-sm:sr-only">{t("Semaine d'après")}</span><ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} />
          </Link>
        </nav>
        {/* a plain GET form: the week of any date, no script needed */}
        <form action="/admin/calendar" className="flex items-center gap-2 sm:ms-auto" data-week-jump>
          {UUID.test(qui) && <input type="hidden" name="qui" value={qui} />}
          <label className="sr-only" htmlFor="cal-jump">{t("Aller à la semaine du")}</label>
          <input id="cal-jump" type="date" name="semaine" required defaultValue={monday} className={`${fieldLook} w-auto`} />
          <button className={quietLook} type="submit">{t("Aller")}</button>
        </form>
      </div>

      {people.length > 0 && (
        <nav aria-label={t("Qui")} className={`${chipRowLook} pb-4`} data-people-chips>
          <Link className={chipLook(!UUID.test(qui))} href={href(monday, "")} aria-current={!UUID.test(qui) ? "page" : undefined}>{t("Tout le monde")}</Link>
          {people.map((p) => (
            <Link key={p.id} className={chipLook(qui === p.id)} href={href(monday, p.id)} aria-current={qui === p.id ? "page" : undefined}>{p.name}</Link>
          ))}
        </nav>
      )}

      {fresh ? (
        <FirstRun
          icon="calendar" help="rendez-vous" title={t("Rien de prévu pour l'instant.")}
          line={t("L'agenda montre la semaine de l'atelier : prises de mesures, visites au showroom, livraisons et poses, jour par jour et pour chacun.")}
          action={booker ? <Link className={primaryLook} href={`/admin/calendar/nouveau?semaine=${monday}`} data-first-action>{t("Ajouter un rendez-vous")}</Link> : undefined}
        />
      ) : e1 || e2 ? (
        <p className="alert alert-bad" role="alert">{t("L'agenda n'a pas pu être lu. Rechargez la page.")}</p>
      ) : (
        <ol className="grid list-none gap-3 p-0 min-[1100px]:grid-cols-7 min-[1100px]:gap-2" data-calendar>
          {days.map((d) => {
            const list = week.get(d)!;
            const isToday = d === today;
            return (
              <li
                key={d}
                className={`flex min-w-0 flex-col gap-2 rounded-[var(--radius-container)] border p-3 min-[1100px]:px-2 ${
                  isToday ? "border-[var(--color-accent)] bg-[var(--color-background-card)] shadow-[inset_0_0_0_1px_var(--color-accent)]"
                  : d < today ? "border-[var(--color-border)] bg-transparent" : "border-[var(--color-border)] bg-[var(--color-background-card)]"}`}
                data-day={d} aria-current={isToday ? "date" : undefined}
              >
                <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold first-letter:uppercase">
                  {dayName(d, t.lang)}{isToday
 && <Badge variant="info" label={t("Aujourd'hui")} />}
                </h2>
                {list.length === 0 ? <p className="text-sm text-[var(--color-text-secondary)]">{t("Rien de prévu.")}</p> : (
                  <ul className="flex list-none flex-col gap-1.5 p-0">
                    {list.map((i) => {
                      const look = `flex min-h-11 min-w-0 flex-col rounded-[var(--radius-element)] border border-l-4 border-[var(--color-border)] px-2.5 py-2 text-sm [overflow-wrap:anywhere] no-underline ${opens ? "hover:bg-[var(--color-overlay-hover)]" : ""} focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 md:min-h-9 ${TINT[i.kind]} ${i.done ? "opacity-60" : ""}`;
                      const marks = { className: look, "data-cal": i.kind, "data-cal-done": i.done ? "1" : undefined };
                      const body = (
                        <>
                          <span className="font-semibold tabular-nums">{i.when}</span>
                          <span className="text-xs font-semibold text-[var(--k)]">{t(CAL_LABEL[i.kind])}{i.done ? t(", fait") : ""}</span>
                          <strong className="font-medium">{i.who}</strong>
                          {i.what && <span className="text-[var(--color-text-secondary)]">{i.what}</span>}
                          {i.person && !UUID.test(qui) && <span className="text-[var(--color-text-secondary)]">{names.get(i.person) ?? t("Ancien membre")}</span>}
                        </>
                      );
                      return <li key={i.key}>{opens ? <Link href={i.href} {...marks}>{body}</Link> : <div {...marks}>{body}</div>}</li>;
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
