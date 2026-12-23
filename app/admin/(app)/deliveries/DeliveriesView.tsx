"use client";

import Link from "next/link";
import { CalendarDays, PackageCheck, Truck } from "lucide-react";
import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import { useT } from "@/app/admin/Providers";
import { FirstRun, PageHeader, primaryLook, quietLook } from "@/components/admin/ui";
import { ListToolbar, ViewEmpty, ViewTable, type ViewColumn, type ViewField, type ViewNav, type ViewOption } from "@/components/admin/ui/views";
import { formatPhone } from "@/lib/admin/phone";
import { formatDay } from "@/lib/admin/time";
import { type ViewQuery, writeView } from "@/lib/admin/views/query";
import { SLOT_LABEL, deliveryLabel } from "@/lib/deliveries/plan";
import {
  AGENDA_LABEL, type Agenda, DAYS, DELIVERY_STATES, type DeliveryItem, type DeliverySection, type DeliveryState, STATE_LABEL, deliveriesView, type deliveryTotals,
} from "@/lib/deliveries/view";
import { formatMAD } from "@/lib/money";
import type { SavedTab, TabCounts } from "@/lib/admin/views/tabs";
import { QuickOut } from "./QuickOut";

const TONE: Record<DeliveryState, BadgeVariant> = { ready: "warning", planned: "neutral", out: "info", delivered: "success" };

/** the deliveries list: which order, for whom, when, who carries it, the cash to collect, the next move */
export function DeliveriesView({ write, open, query, counts, saved, items, sections, totals, zones, couriers, clients, today, any, cap, failed }: {
  /** may plan and move a delivery (deliveries.write) */
  write: boolean;
  /** may open an order's page (sales.read): else the rows are plain, and no money shows */
  open: boolean;
  query: ViewQuery;
  counts: TabCounts;
  saved: SavedTab[];
  items: DeliveryItem[];
  sections: DeliverySection[];
  totals: ReturnType<typeof deliveryTotals>;
  zones: ViewOption[];
  couriers: ViewOption[];
  clients: ViewOption[];
  today: string;
  /** whether there is anything at all, filters aside */
  any: boolean;
  /** how many rows were read when there are more than one read returns */
  cap: number | null;
  failed: boolean;
}) {
  const t = useT();
  const nav: ViewNav = { spec: deliveriesView, query, path: "/admin/deliveries", page: "deliveries" };
  const noZone = t("Ville à préciser"), nobody = t("Personne de choisi");
  const fields: ViewField[] = [
    { key: "state", label: t("État"), options: DELIVERY_STATES.map((v) => ({ value: v, label: t(STATE_LABEL[v]) })) },
    { key: "day", label: t("Jour"), options: DAYS.map((v) => ({ value: v, label: t(AGENDA_LABEL[v]) })) },
    { key: "mode", label: t("Transport"), options: [{ value: "van", label: t("Camionnette") }, { value: "courier", label: t("Coursier") }] },
    { key: "courier", label: t("Qui livre"), options: [...couriers, { value: "none", label: nobody }] },
    { key: "zone", label: t("Zone"), options: [...zones, { value: "none", label: noZone }] },
    { key: "client", label: t("Client"), options: clients, menu: false },
  ];
  const toCollect = (c: number) => (c > 0 ? t("{amount} à encaisser", { amount: formatMAD(c) }) : "");
  const summary = [
    totals.today > 0 && t("{n} aujourd'hui", { n: totals.today }),
    totals.late > 0 && t("{n} en retard", { n: totals.late }),
    totals.coming > 0 && t("{n} à venir", { n: totals.coming }),
    totals.undated > 0 && t("{n} sans date", { n: totals.undated }),
    totals.courier > 0 && t("{n} chez le coursier", { n: totals.courier }),
    totals.ready > 0 && t.n(totals.ready, "{n} prête sans livraison", "{n} prêtes sans livraison"),
    toCollect(totals.collectC),
  ].filter(Boolean).join(" · ");

  const name = (s: DeliverySection) =>
    query.group === "day" ? t(AGENDA_LABEL[s.key as Agenda])
      : query.group === "state" ? t(STATE_LABEL[s.key as DeliveryState])
      : s.label ?? (query.group === "zone" ? noZone : query.group === "courier" ? nobody : "—");
  const title = (s: DeliverySection) => {
    const g = query.group!;
    const named = g === "zone" || g === "courier" || g === "client";
    const only = writeView(deliveriesView, { ...query, f: { ...query.f, [g]: [s.key] }, group: deliveriesView.defaults.group });
    return (
      <>
        <span className="text-[13px] font-semibold">{name(s)}</span>
        {named && !query.f[g] && (
          <Link
            href={`/admin/deliveries?${only}`}
            className="inline-flex min-h-11 items-center text-xs font-normal text-[var(--color-text-secondary)] underline-offset-2 hover:text-[var(--color-text-primary)] hover:underline md:min-h-0"
            data-only={s.key}
          >
            {t("Ces livraisons seulement")}<span className="sr-only"> : {name(s)}</span>
          </Link>
        )}
      </>
    );
  };
  const meta = (s: DeliverySection) =>
    s.rows.length === 0 ? t("Rien de prévu aujourd'hui.") : [String(s.rows.length), toCollect(s.collectC)].filter(Boolean).join(" · ");

  const state = (d: DeliveryItem) =>
    d.state === "ready" ? <Badge variant={TONE.ready} label={t("À prévoir")} /> : <Badge variant={TONE[d.state]} label={t(deliveryLabel(d.state, d.mode!))} />;
  const when = (d: DeliveryItem) => {
    if (d.state === "ready") return d.dueOn ? t("Promise le {date}", { date: formatDay(d.dueOn) }) : t("Date à fixer");
    if (!d.day) return t("Date à fixer");
    const slot = d.slot ? `, ${t(SLOT_LABEL[d.slot]).toLowerCase()}` : "";
    const day = `${d.day === today ? t("Aujourd'hui") : formatDay(d.day)}${d.state === "delivered" ? "" : slot}`;
    return d.agenda === "late" ? <span className="font-medium text-[var(--color-text-error)]">{day}<span className="sr-only">, {t("En retard")}</span></span> : day;
  };
  const who = (d: DeliveryItem) => {
    if (d.state === "ready") return null;
    const Icon = d.mode === "van" ? Truck : PackageCheck;
    return (
      <span className="flex items-start gap-1.5">
        <Icon aria-hidden="true" size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {[d.who ?? t("Camionnette"), d.tracking, d.install && t("avec pose")].filter(Boolean).join(", ")}
        </span>
      </span>
    );
  };
  const href = (d: DeliveryItem) => `/admin/orders/${d.number}?tab=livraison#livraison`;

  return (
    <div className="flex flex-col gap-4" data-deliveries>
      <PageHeader
        title={t("Livraisons")}
        subtitle={<span data-deliveries-summary>{summary || t("Aucune livraison en cours")}</span>}
        primary={<Link className={quietLook} href="/admin/calendar" data-to-calendar><CalendarDays aria-hidden="true" size={16} strokeWidth={1.75} />{t("Agenda")}</Link>}
      />
      {failed && <p className="alert alert-bad" role="alert">{t("Une partie des livraisons n'a pas pu être lue. Rechargez la page.")}</p>}
      {!any && !failed && Object.keys(query.f).length === 0 && !query.q ? (
        <FirstRun
          icon="truck" help="livrer" title={t("Aucune livraison.")}
          line={t("Une commande prête apparaît ici : prévoyez sa livraison depuis sa page, puis suivez-la jusqu'à la remise et l'encaissement.")}
          action={open ? <Link className={primaryLook} href="/admin/orders" data-first-action>{t("Voir les commandes")}</Link> : undefined}
        />
      ) : (
        <>
          <ListToolbar nav={nav} counts={counts} saved={saved} fields={fields} sorts={[{ key: "day", label: t("Jour") }, ...(open ? [{ key: "collect", label: t("Montant à encaisser") }] : [])]}
            searchLabel={t("Nom, téléphone, ville, C-2026-… ou suivi")} groupInList />
          {cap !== null && (
            <p className="alert" role="status" data-deliveries-capped>
              {t("Plus de {n} lignes à lire : la liste et ses totaux sont incomplets.", { n: cap })}
            </p>
          )}
          {items.length === 0 ? (
            <ViewEmpty nav={nav} title={any ? t("Aucune livraison ne correspond.") : t("Aucune livraison.")} />
          ) : (
            <ViewTable
              nav={nav}
              caption={t("Livraisons")}
              rows={items}
              sections={query.group ? sections.map((s) => ({ key: s.key, title: title(s), meta: meta(s), rows: s.rows })) : undefined}
              rowKey={(d) => d.id}
              href={(d) => (open ? href(d) : null)}
              columns={[
                {
                  key: "number",
                  label: t("Commande"),
                  cell: (d) => (
                    <span
                      className="flex flex-col gap-0.5"
                      data-delivery-card={d.state === "ready" ? undefined : d.number}
                      data-waiting={d.state === "ready" ? d.number : undefined}
                      data-delivery={d.state}
                      data-late={d.agenda === "late" ? "1" : undefined}
                    >
                      <span className="whitespace-nowrap tabular-nums">{d.number}</span>
                      {/* on a phone the other columns are hidden: what matters goes under the number */}
                      <span className="flex flex-col items-start gap-1 text-sm font-normal md:hidden">
                        <span className="[overflow-wrap:anywhere]">{[d.client, d.zone].filter(Boolean).join(", ")}</span>
                        <span className="text-[var(--color-text-secondary)] tabular-nums">{when(d)}</span>
                        <span className="text-[var(--color-text-secondary)]">{who(d)}</span>
                        {d.collectC > 0 && <span className="tabular-nums">{toCollect(d.collectC)}</span>}
                        {state(d)}
                      </span>
                    </span>
                  ),
                },
                {
                  key: "client",
                  label: t("Client"),
                  hideOnPhone: true,
                  cell: (d) => (
                    <>
                      <span className="[overflow-wrap:anywhere]">{d.client}</span>
                      <span className="block text-xs text-[var(--color-text-secondary)] tabular-nums">
                        {[d.zone, d.phone && formatPhone(d.phone), d.itemsN > 1 && t("{n} pièces", { n: d.itemsN })].filter(Boolean).join(" · ")}
                      </span>
                    </>
                  ),
                },
                { key: "day", label: t("Jour"), sort: "day", hideOnPhone: true, cell: (d) => <span className="tabular-nums">{when(d)}</span> },
                { key: "who", label: t("Qui livre"), hideOnPhone: true, cell: (d) => who(d) ?? "—" },
                { key: "state", label: t("État"), hideOnPhone: true, cell: state },
                ...(open ? [{
                  key: "collect",
                  label: t("À encaisser"),
                  sort: "collect",
                  numeric: true,
                  hideOnPhone: true,
                  cell: (d) => <span className="whitespace-nowrap">{d.collectC ? formatMAD(d.collectC) : "—"}</span>,
                }] satisfies ViewColumn<DeliveryItem>[] : []),
                {
                  key: "next",
                  label: t("Action"),
                  numeric: true,
                  cell: (d) => (
                    // above the row's link, which covers the whole row
                    <div className="relative z-[1] ml-auto flex w-fit flex-col items-end gap-2 lg:flex-row lg:items-center">
                      {write && open && d.state === "ready" && <Link className={quietLook} href={href(d)} aria-label={t("Prévoir la livraison de {n}", { n: d.number })} data-plan-delivery>{t("Prévoir")}</Link>}
                      {d.trackingUrl && <a className={quietLook} href={d.trackingUrl} target="_blank" rel="noopener noreferrer">{t("Suivre le colis")}</a>}
                      {write && d.state === "planned" && <QuickOut id={d.id} courier={d.mode === "courier"} />}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </>
      )}
    </div>
  );
}
