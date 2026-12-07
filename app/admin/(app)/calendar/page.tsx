import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { TZ, localToUtc, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { SLOT_LABEL, isSlot } from "@/lib/deliveries/plan";
import { supabaseServer } from "@/lib/supabase/server";
import {
  CAL_LABEL, type CalItem, type Kind, SLOT_START, addDays, byDay, dayName, mondayOf, weekDays, weekLabel,
} from "@/lib/visits/plan";

export const metadata = { title: "Agenda" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "10:30" in Oujda's time, and its minutes since midnight to sort the day */
function clock(iso: string): { hm: string; min: number } {
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  return { hm, min: Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)) };
}
const hm = (s: string) => s.replace(":", " h ");

/** the week ahead: deliveries, fittings, measure visits and showroom appointments, day by day */
export default async function Calendar({ searchParams }: { searchParams: Promise<{ semaine?: string; qui?: string }> }) {
  await requireCan("team");
  const { semaine = "", qui = "" } = await searchParams;
  const today = todayLocal();
  const monday = mondayOf(DAY.test(semaine) && !Number.isNaN(Date.parse(semaine)) ? semaine : today);
  const days = weekDays(monday);
  const next = addDays(monday, 7);
  const from = localToUtc(`${monday}T00:00`) ?? new Date(`${monday}T00:00:00Z`);
  const to = localToUtc(`${next}T00:00`) ?? new Date(`${next}T00:00:00Z`);

  const sb = await supabaseServer();
  const [{ data: trips, error: e1 }, { data: visits, error: e2 }, { data: team }] = await Promise.all([
    sb.from("delivery_list").select("id, number, client_name, mode, status, planned_on, slot, city, client_city, driver_id, install, courier")
      .in("status", ["planned", "out", "delivered"]).gte("planned_on", monday).lt("planned_on", next),
    sb.from("appointment_list").select("id, kind, status, starts_at, minutes, address, city, staff_id, client_id, client_name, client_city, request_number")
      .neq("status", "cancelled").gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()),
    sb.from("profiles").select("id, full_name"),
  ]);
  const names = new Map((team ?? []).map((p) => [p.id, p.full_name]));

  const items: CalItem[] = [
    ...(trips ?? []).map((d): CalItem => {
      const van = d.mode === "van";
      const slot = isSlot(d.slot) ? d.slot : null;
      return {
        key: `d-${d.id}`, day: d.planned_on!, kind: !van ? "courier" : d.install ? "install" : "delivery",
        sort: !van ? 8 * 60 : slot ? SLOT_START[slot] : 24 * 60,
        when: !van ? "Coursier" : slot ? SLOT_LABEL[slot] : "Heure à fixer",
        who: d.client_name!, what: [d.number, !van ? d.courier : null, d.city ?? d.client_city].filter(Boolean).join(", "),
        href: `/admin/orders/${d.number}?tab=livraison#livraison`, done: d.status === "delivered", person: van ? d.driver_id : null,
      };
    }),
    ...(visits ?? []).map((a): CalItem => {
      const start = clock(a.starts_at!), end = clock(new Date(new Date(a.starts_at!).getTime() + a.minutes! * 60_000).toISOString());
      return {
        key: `a-${a.id}`, day: todayLocal(new Date(a.starts_at!)), kind: a.kind as Kind, sort: start.min,
        when: `${hm(start.hm)} – ${hm(end.hm)}`, who: a.client_name!,
        what: a.kind === "measure" ? [a.address, a.city].filter(Boolean).join(", ") : "Au showroom",
        href: a.request_number ? `/admin/requests/${a.request_number}#visite` : `/admin/clients/${a.client_id}#visite`,
        done: a.status === "done" || a.status === "missed", person: a.staff_id,
      };
    }),
  ];
  const people = [...new Set(items.flatMap((i) => (i.person ? [i.person] : [])))]
    .map((id) => ({ id, name: names.get(id) ?? "Ancien membre" })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  const shown = UUID.test(qui) ? items.filter((i) => i.person === qui) : items;
  const week = byDay(days, shown);
  const href = (w: string, who = qui) => `/admin/calendar?${new URLSearchParams({ ...(w !== mondayOf(today) ? { semaine: w } : {}), ...(who ? { qui: who } : {}) })}`.replace(/\?$/, "");

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Agenda</h1>
          <p className="meta" data-week={monday}>Semaine du {weekLabel(monday)}{shown.length ? `, ${shown.length} rendez-vous et livraisons` : ""}</p>
        </div>
        <nav className="row" aria-label="Semaines">
          <Link className="btn btn-quiet btn-small" href={href(addDays(monday, -7))} data-week-prev><ChevronLeft aria-hidden="true" strokeWidth={1.75} />Semaine d&apos;avant</Link>
          {monday !== mondayOf(today) && <Link className="btn btn-quiet btn-small" href={href(mondayOf(today))} data-week-now>Cette semaine</Link>}
          <Link className="btn btn-quiet btn-small" href={href(next)} data-week-next>Semaine d&apos;après<ChevronRight aria-hidden="true" strokeWidth={1.75} /></Link>
        </nav>
      </header>

      {people.length > 0 && (
        <nav aria-label="Qui">
          <ul className="row chips">
            <li><Link className="chip" href={href(monday, "")} aria-current={!UUID.test(qui) ? "page" : undefined}>Tout le monde</Link></li>
            {people.map((p) => (
              <li key={p.id}><Link className="chip" href={href(monday, p.id)} aria-current={qui === p.id ? "page" : undefined}>{p.name}</Link></li>
            ))}
          </ul>
        </nav>
      )}

      {e1 || e2 ? (
        <p className="alert alert-bad" role="alert">L&apos;agenda n&apos;a pas pu être lu. Rechargez la page.</p>
      ) : (
        <ol className="cal" data-calendar>
          {days.map((d) => {
            const list = week.get(d)!;
            const past = d < today;
            return (
              <li key={d} className={d === today ? "cal-day is-today" : past ? "cal-day is-past" : "cal-day"} data-day={d} aria-current={d === today ? "date" : undefined}>
                <h2>{dayName(d)}{d === today && <span className="pill pill-brass">Aujourd&apos;hui</span>}</h2>
                {list.length === 0 ? <p className="meta">Rien de prévu.</p> : (
                  <ul className="cal-items">
                    {list.map((i) => (
                      <li key={i.key}>
                        <Link href={i.href} className={`cal-item cal-${i.kind}${i.done ? " is-done" : ""}`} data-cal={i.kind} data-cal-done={i.done ? "1" : undefined}>
                          <span className="cal-when">{i.when}</span>
                          <span className="cal-kind">{CAL_LABEL[i.kind]}{i.done ? ", fait" : ""}</span>
                          <strong>{i.who}</strong>
                          {i.what && <span className="meta">{i.what}</span>}
                          {i.person && !UUID.test(qui) && <span className="meta">{names.get(i.person) ?? "Ancien membre"}</span>}
                        </Link>
                      </li>
                    ))}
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
