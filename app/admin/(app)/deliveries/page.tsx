import { CalendarDays, PackageCheck, Truck } from "lucide-react";
import Link from "next/link";
import { formatDay, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { SLOT_LABEL, type DeliveryStatus, type Mode, deliveryLabel, deliveryPill, groupDeliveries, isSlot } from "@/lib/deliveries/plan";
import { formatMAD } from "@/lib/money";
import { supabaseServer } from "@/lib/supabase/server";
import { QuickOut } from "./QuickOut";

export const metadata = { title: "Livraisons" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Row = {
  id: string; order_id: string; number: string; client_name: string; mode: Mode; status: DeliveryStatus;
  planned_on: string | null; slot: string | null; city: string | null; client_city: string | null; driver_id: string | null;
  install: boolean; courier: string | null; tracking: string | null; tracking_url: string | null; cod_c: number; items_n: number;
  delivered_at: string | null;
};

const GROUPS = [
  { key: "late", label: "En retard" },
  { key: "today", label: "Aujourd'hui" },
  { key: "tomorrow", label: "Demain" },
  { key: "week", label: "Cette semaine" },
  { key: "later", label: "Plus tard" },
  { key: "undated", label: "Date à fixer" },
  { key: "courier", label: "Chez le coursier" },
] as const;

const OPEN_CAP = 200;

/** the deliveries: what leaves today and this week, what is late, what couriers still carry, what is ready with no delivery yet */
export default async function Deliveries({ searchParams }: { searchParams: Promise<{ qui?: string }> }) {
  await requireCan("deliveries.read");
  const { qui = "" } = await searchParams;
  const sb = await supabaseServer();
  const today = todayLocal();
  // delivered in the last seven days, counted from the start of that day
  const since = new Date(`${today}T00:00:00Z`);
  since.setUTCDate(since.getUTCDate() - 7);
  const cols = "id, order_id, number, client_name, mode, status, planned_on, slot, city, client_city, driver_id, install, courier, tracking, tracking_url, cod_c, items_n, delivered_at";
  const [{ data: open, error }, { data: done }, { data: ready }, { data: team }] = await Promise.all([
    sb.from("delivery_list").select(cols).in("status", ["planned", "out"]).order("planned_on", { ascending: true, nullsFirst: false }).order("created_at").limit(OPEN_CAP + 1),
    sb.from("delivery_list").select(cols).eq("status", "delivered").gte("delivered_at", since.toISOString()).order("delivered_at", { ascending: false }).limit(30),
    sb.from("production_board").select("id, number, client_name, due_on").eq("status", "ready").order("due_on", { ascending: true, nullsFirst: false }).limit(OPEN_CAP),
    sb.from("profiles").select("id, full_name"),
  ]);
  const names = new Map((team ?? []).map((p) => [p.id, p.full_name]));
  // D6: the board is the work in hand; past OPEN_CAP the oldest dates stay, and the page says so
  const capped = (open ?? []).length > OPEN_CAP;
  const all = (open ?? []).slice(0, OPEN_CAP) as Row[];

  // who: everything, the van, couriers, one driver, or one courier
  const match = (d: Row) =>
    !qui ? true : qui === "van" || qui === "courier" ? d.mode === qui
      : UUID.test(qui) ? d.driver_id === qui : qui.startsWith("c:") ? d.courier === qui.slice(2) : true;
  const list = all.filter(match);
  const g = groupDeliveries(list, today);
  const planned = new Set(all.map((d) => d.order_id));
  const waiting = (ready ?? []).filter((o) => !planned.has(o.id!));
  const drivers = [...new Set(all.flatMap((d) => (d.driver_id ? [d.driver_id] : [])))];
  const couriers = [...new Set(all.flatMap((d) => (d.courier ? [d.courier] : [])))];
  const filters = [
    { v: "", label: "Tout" }, { v: "van", label: "Camionnette" }, { v: "courier", label: "Coursiers" },
    ...drivers.map((id) => ({ v: id, label: names.get(id) ?? "Ancien membre" })),
    ...couriers.map((c) => ({ v: `c:${c}`, label: c })),
  ];
  const summary = [
    g.today.length && `${g.today.length} aujourd'hui`,
    g.late.length && `${g.late.length} en retard`,
    g.courier.length && `${g.courier.length} chez le coursier`,
    waiting.length && `${waiting.length} prête${waiting.length > 1 ? "s" : ""} sans livraison`,
  ].filter(Boolean).join(", ");

  const card = (d: Row, late = false) => (
    <li key={d.id} className={late ? "board-card is-late" : "board-card"} data-delivery-card={d.number} data-delivery={d.status} data-late={late ? "1" : undefined}>
      <Link className="board-link" href={`/admin/orders/${d.number}?tab=livraison#livraison`}>
        <strong>{d.client_name}</strong>
        <span className="meta">
          {d.number}{d.items_n > 1 ? `, ${d.items_n} miroirs` : ""}{(d.city ?? d.client_city) ? `, ${d.city ?? d.client_city}` : ""}
        </span>
      </Link>
      <span className="meta delivery-how">
        {d.mode === "van" ? <Truck aria-hidden="true" strokeWidth={1.75} /> : <PackageCheck aria-hidden="true" strokeWidth={1.75} />}
        {d.mode === "van"
          ? `${d.planned_on && d.planned_on !== today ? `${formatDay(d.planned_on)}, ` : ""}${isSlot(d.slot) ? SLOT_LABEL[d.slot].toLowerCase() : "heure à fixer"}${d.driver_id ? `, ${names.get(d.driver_id) ?? "ancien membre"}` : ""}${d.install ? ", avec pose" : ""}`
          : `${d.courier}${d.tracking ? `, ${d.tracking}` : ""}${d.planned_on && d.status === "planned" && d.planned_on !== today ? `, le ${formatDay(d.planned_on)}` : ""}`}
      </span>
      {d.cod_c > 0 && <span className="meta">À encaisser : {formatMAD(d.cod_c)}</span>}
      <span className="row">
        <span className={late ? "pill pill-bad" : deliveryPill(d.status)}>{late ? `Prévue le ${formatDay(d.planned_on!)}` : deliveryLabel(d.status, d.mode)}</span>
        {d.tracking_url && <a className="link" href={d.tracking_url} target="_blank" rel="noopener noreferrer">Suivre le colis</a>}
      </span>
      {d.status === "planned" && <QuickOut id={d.id} courier={d.mode === "courier"} />}
    </li>
  );

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Livraisons</h1>
          <p className="meta">{summary || "Aucune livraison en cours"}</p>
        </div>
        <Link className="btn btn-quiet btn-small" href="/admin/calendar" data-to-calendar><CalendarDays aria-hidden="true" strokeWidth={1.75} />Agenda</Link>
      </header>
      {capped && <p className="alert" role="status" data-deliveries-capped>Plus de {OPEN_CAP} livraisons en cours : seules les {OPEN_CAP} plus proches sont affichées.</p>}
      {all.length > 0 ? (
        <nav aria-label="Qui livre">
          <ul className="row chips">
            {filters.map((f) => (
              <li key={f.v}>
                <Link className="chip" href={f.v ? `/admin/deliveries?qui=${encodeURIComponent(f.v)}` : "/admin/deliveries"} aria-current={qui === f.v ? "page" : undefined}>{f.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {error ? (
        <p className="alert alert-bad" role="alert">Les livraisons n&apos;ont pas pu être lues. Rechargez la page.</p>
      ) : all.length === 0 && waiting.length === 0 && (done ?? []).length === 0 ? (
        <p className="card empty">
          <Truck aria-hidden="true" strokeWidth={1.75} />
          <span>Aucune livraison. Une commande prête apparaît ici : prévoyez sa livraison depuis sa page.</span>
        </p>
      ) : (
        <div className="board deliveries-board">
          {waiting.length > 0 && !qui && (
            <section className="board-col" aria-labelledby="col-waiting" data-col="waiting">
              <h2 id="col-waiting">Prêtes, à livrer<span className="meta">{waiting.length}</span></h2>
              <ul className="board-cards">
                {waiting.map((o) => (
                  <li key={o.id} className="board-card" data-waiting={o.number}>
                    <Link className="board-link" href={`/admin/orders/${o.number}?tab=livraison#livraison`}>
                      <strong>{o.client_name}</strong>
                      <span className="meta">{o.number}{o.due_on ? `, promise le ${formatDay(o.due_on)}` : ""}</span>
                    </Link>
                    <Link className="btn btn-quiet" href={`/admin/orders/${o.number}?tab=livraison#livraison`}>Prévoir la livraison</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {GROUPS.map(({ key, label }) => {
            const rows = g[key];
            if (rows.length === 0 && key !== "today") return null;
            return (
              <section key={key} className="board-col" aria-labelledby={`col-${key}`} data-col={key}>
                <h2 id={`col-${key}`}>{label}<span className="meta">{rows.length}</span></h2>
                {rows.length === 0 ? <p className="meta">Rien de prévu aujourd&apos;hui.</p> : (
                  <ul className="board-cards">{rows.map((d) => card(d, key === "late"))}</ul>
                )}
              </section>
            );
          })}
          {(done ?? []).length > 0 && (
            <section className="board-col" aria-labelledby="col-done" data-col="done">
              <h2 id="col-done">Livrées ces 7 jours<span className="meta">{done!.length}</span></h2>
              <ul className="board-cards">{(done as Row[]).filter(match).map((d) => card(d))}</ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}
