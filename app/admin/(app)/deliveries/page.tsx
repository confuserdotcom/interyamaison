import { adminT } from "@/lib/admin/lang-server";
import { CalendarDays, PackageCheck, Truck } from "lucide-react";
import Link from "next/link";
import type React from "react";
import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { PageHeader, cardLook, chipLook, chipRowLook, quietLook } from "@/components/admin/ui";
import { formatDay, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { SLOT_LABEL, type DeliveryStatus, type Mode, deliveryLabel, groupDeliveries, isSlot } from "@/lib/deliveries/plan";
import { formatMAD } from "@/lib/money";
import { supabaseServer } from "@/lib/supabase/server";
import { QuickOut } from "./QuickOut";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Livraisons") };
}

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

const TONE: Record<DeliveryStatus, BadgeVariant | undefined> = { planned: undefined, out: "blue", delivered: "success", cancelled: "error" };

/**
 * The deliveries, most urgent first (CON-73): what is late, what leaves today, what is ready with
 * no delivery yet, then the rest of the week, couriers, and the last seven days.
 * The deliveries: what leaves today and this week, what is late, what couriers still carry, what is ready with no delivery yet */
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
    <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3" data-delivery-card={d.number} data-delivery={d.status} data-late={late ? "1" : undefined}>
      <Link href={`/admin/orders/${d.number}?tab=livraison#livraison`}
        className="flex min-h-11 min-w-0 flex-1 basis-56 flex-col justify-center rounded-lg no-underline hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
        <strong className="truncate font-semibold">{d.client_name}</strong>
        <span className="truncate text-sm text-[var(--color-text-secondary)]">
          {d.number}{d.items_n > 1 ? `, ${d.items_n} miroirs` : ""}{(d.city ?? d.client_city) ? `, ${d.city ?? d.client_city}` : ""}
        </span>
      </Link>
      {/* on a phone this takes its own line: as flex-1 (basis 0) it squeezed in beside the name and
          "3 750 MAD" ran out of the card (CON-136) */}
      <span className="flex min-w-0 basis-56 flex-col gap-0.5 text-sm max-sm:basis-full">
        <span className="flex items-center gap-1.5 text-[var(--color-text-secondary)] [&_svg]:size-4 [&_svg]:shrink-0">
          {d.mode === "van" ? <Truck aria-hidden="true" strokeWidth={1.75} /> : <PackageCheck aria-hidden="true" strokeWidth={1.75} />}
          <span className="truncate">
            {d.mode === "van"
              ? `${d.planned_on && d.planned_on !== today ? `${formatDay(d.planned_on)}, ` : ""}${isSlot(d.slot) ? SLOT_LABEL[d.slot].toLowerCase() : "heure à fixer"}${d.driver_id ? `, ${names.get(d.driver_id) ?? "ancien membre"}` : ""}${d.install ? ", avec pose" : ""}`
              : `${d.courier}${d.tracking ? `, ${d.tracking}` : ""}${d.planned_on && d.status === "planned" && d.planned_on !== today ? `, le ${formatDay(d.planned_on)}` : ""}`}
          </span>
        </span>
        {d.cod_c > 0 && <span className="tabular-nums">À encaisser : {formatMAD(d.cod_c)}</span>}
      </span>
      <span className="flex shrink-0 flex-wrap items-center gap-2">
        <Badge label={late ? `Prévue le ${formatDay(d.planned_on!)}` : deliveryLabel(d.status, d.mode)} variant={late ? "error" : TONE[d.status]} />
        {d.tracking_url && <a className={quietLook} href={d.tracking_url} target="_blank" rel="noopener noreferrer">Suivre le colis</a>}
        {d.status === "planned" && <QuickOut id={d.id} courier={d.mode === "courier"} />}
      </span>
    </li>
  );

  // one section per group, most urgent first: late, today, then what is ready but not planned yet
  const section = (key: string, label: string, n: number, body: React.ReactNode) => (
    <section key={key} className="flex flex-col gap-1" aria-labelledby={`col-${key}`} data-col={key}>
      <h2 id={`col-${key}`} className={`flex items-baseline gap-2 px-3 text-xs font-semibold tracking-wide uppercase ${key === "late" ? "text-[var(--color-text-error)]" : "text-[var(--color-text-secondary)]"}`}>
        {label}<span className="tabular-nums font-normal">{n}</span>
      </h2>
      {body}
    </section>
  );
  const rowsCard = (children: React.ReactNode) => <ul className={`${cardLook} gap-0! divide-y divide-[var(--color-border)] p-0!`}>{children}</ul>;
  const group = (key: (typeof GROUPS)[number]["key"]) => {
    const { label } = GROUPS.find((x) => x.key === key)!;
    const rows = g[key];
    if (rows.length === 0 && key !== "today") return null;
    return section(key, label, rows.length, rows.length === 0
      ? <p className="px-3 text-sm text-[var(--color-text-secondary)]">Rien de prévu aujourd&apos;hui.</p>
      : rowsCard(rows.map((d) => card(d, key === "late"))));
  };
  const waitingSection = waiting.length > 0 && !qui && section("waiting", "Prêtes, à livrer", waiting.length, rowsCard(waiting.map((o) => (
    <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3" data-waiting={o.number}>
      <Link href={`/admin/orders/${o.number}?tab=livraison#livraison`}
        className="flex min-h-11 min-w-0 flex-1 basis-56 flex-col justify-center rounded-lg no-underline hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
        <strong className="truncate font-semibold">{o.client_name}</strong>
        <span className="truncate text-sm text-[var(--color-text-secondary)]">{o.number}{o.due_on ? `, promise le ${formatDay(o.due_on)}` : ""}</span>
      </Link>
      <Link className={quietLook} href={`/admin/orders/${o.number}?tab=livraison#livraison`} data-plan-delivery>Prévoir la livraison</Link>
    </li>
  ))));

  return (
    <>
      <PageHeader
        title="Livraisons"
        subtitle={summary || "Aucune livraison en cours"}
        primary={<Link className={quietLook} href="/admin/calendar" data-to-calendar><CalendarDays aria-hidden="true" size={16} strokeWidth={1.75} />Agenda</Link>}
      />
      {capped && <p className="alert mb-3" role="status" data-deliveries-capped>Plus de {OPEN_CAP} livraisons en cours : seules les {OPEN_CAP} plus proches sont affichées.</p>}
      {all.length > 0 ? (
        <nav aria-label="Qui livre" className={`${chipRowLook} pb-4`} data-qui-chips>
          {filters.map((f) => (
            <Link key={f.v} className={chipLook(qui === f.v)} href={f.v ? `/admin/deliveries?qui=${encodeURIComponent(f.v)}` : "/admin/deliveries"} aria-current={qui === f.v ? "page" : undefined}>{f.label}</Link>
          ))}
        </nav>
      ) : null}

      {error ? (
        <p className="alert alert-bad" role="alert">Les livraisons n&apos;ont pas pu être lues. Rechargez la page.</p>
      ) : all.length === 0 && waiting.length === 0 && (done ?? []).length === 0 ? (
        <EmptyState headingLevel={2} title="Aucune livraison."
          description="Une commande prête apparaît ici : prévoyez sa livraison depuis sa page." />
      ) : (
        <div className="flex flex-col gap-6" data-deliveries>
          {group("late")}
          {group("today")}
          {waitingSection}
          {group("tomorrow")}
          {group("week")}
          {group("later")}
          {group("undated")}
          {group("courier")}
          {(done ?? []).length > 0 && section("done", "Livrées ces 7 jours", done!.length, rowsCard((done as Row[]).filter(match).map((d) => card(d))))}
        </div>
      )}
    </>
  );
}
