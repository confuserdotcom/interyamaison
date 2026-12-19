"use client";

import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import Link from "next/link";
import { useT } from "@/app/admin/Providers";
import { FirstRun, PageHeader, primaryLook } from "@/components/admin/ui";
import { ListToolbar, ViewEmpty, ViewTable, type ViewColumn, type ViewField, type ViewNav } from "@/components/admin/ui/views";
import { formatDay } from "@/lib/admin/time";
import type { SavedTab, TabCounts } from "@/lib/admin/views/tabs";
import type { ViewQuery } from "@/lib/admin/views/query";
import { PROMISED } from "@/lib/orders/view";
import { KINDS, PIECE_LABEL, PROMISED_LABEL, STAGES, type Stage, type WorkItem, type WorkSection, productionView, stageOf } from "@/lib/production/view";
import { useBoardSelect } from "./BoardBulk";
import { BoardMove } from "./BoardMove";

const TONE: Record<Stage, BadgeVariant> = { confirmed: "warning", in_production: "info", ready: "success", on_hold: "neutral" };

/** the workshop list: who, how far along, when it was promised, the next move */
export function ProductionView({ move, open, query, counts, saved, items, sections, totals, any, cap, failed }: {
  /** may move an order on (sales.write): else no tick box and no step button */
  move: boolean;
  /** may open an order's page (sales.read): else the rows are plain */
  open: boolean;
  query: ViewQuery;
  counts: TabCounts;
  saved: SavedTab[];
  items: WorkItem[];
  sections: WorkSection[];
  totals: { count: number; late: number };
  /** whether the workshop has any order at all, filters aside */
  any: boolean;
  /** how many orders were read when there are more than one read returns */
  cap: number | null;
  failed: boolean;
}) {
  const t = useT();
  const select = useBoardSelect() ?? undefined;
  const nav: ViewNav = { spec: productionView, query, path: "/admin/production", page: "production" };
  const fields: ViewField[] = [
    { key: "stage", label: t("Étape"), options: STAGES.map((v) => ({ value: v, label: t(stageOf(v).label) })) },
    { key: "promised", label: t("Date promise"), options: PROMISED.map((v) => ({ value: v, label: t(PROMISED_LABEL[v]) })) },
    { key: "kind", label: t("Type de pièce"), options: KINDS.map((v) => ({ value: v, label: t(PIECE_LABEL[v]) })) },
  ];
  const late = (n: number) => (n ? t("{n} en retard", { n }) : "");
  const title = (s: WorkSection) => t(query.group === "stage" ? stageOf(s.key as Stage).label : PROMISED_LABEL[s.key as WorkItem["promised"]]);
  // a week called "En retard" does not need to say again that all of it is late
  const meta = (s: WorkSection) => [String(s.rows.length), s.key !== "overdue" && late(s.late)].filter(Boolean).join(" · ");

  const due = (o: WorkItem) =>
    !o.due ? <span className="text-[var(--color-text-secondary)]">{t("Sans date")}</span>
      : o.promised === "overdue" ? <Badge variant="error" label={t("Promise le {date}", { date: formatDay(o.due) })} />
      : <span className="whitespace-nowrap text-[var(--color-text-secondary)] tabular-nums">{t("Promise le {date}", { date: formatDay(o.due) })}</span>;
  const progress = (o: WorkItem) =>
    o.stepsN > 0 && (
      <span className="flex w-32 items-center gap-2 text-sm text-[var(--color-text-secondary)] tabular-nums">
        <progress
          className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-[var(--color-background-muted)] [&::-webkit-progress-value]:bg-[var(--color-accent)] [&::-moz-progress-bar]:bg-[var(--color-accent)]"
          max={o.stepsN}
          value={o.doneN}
          aria-label={t("{done} étapes faites sur {n}", { done: o.doneN, n: o.stepsN })}
        />
        <span data-progress={`${o.doneN}/${o.stepsN}`}>{o.doneN}/{o.stepsN}</span>
      </span>
    );
  const stage = (o: WorkItem) => <Badge variant={TONE[o.stage]} label={t(stageOf(o.stage).label)} />;
  const pieces = (o: WorkItem) => o.kinds.map((k) => t(PIECE_LABEL[k])).join(", ");

  return (
    <div className="flex flex-col gap-4" data-board>
      <PageHeader
        title={t("Atelier")}
        subtitle={
          <span data-production-summary>
            {any ? [t.n(totals.count, "{n} commande", "{n} commandes"), late(totals.late)].filter(Boolean).join(" · ") : t("Rien à l'atelier")}
          </span>
        }
      />
      {failed && <p className="alert alert-bad" role="alert">{t("Une partie de l'atelier n'a pas pu être lue. Rechargez la page.")}</p>}
      {!any && !failed && Object.keys(query.f).length === 0 && !query.q ? (
        <FirstRun
          icon="hammer" help="fabriquer" title={t("Aucune commande à fabriquer.")}
          line={t("Une commande confirmée arrive ici, dans « À lancer ». L'atelier la suit étape par étape jusqu'à « Prêtes ».")}
          action={open ? <Link className={primaryLook} href="/admin/orders" data-first-action>{t("Voir les commandes")}</Link> : undefined}
        />
      ) : (
        <>
          <ListToolbar nav={nav} counts={counts} saved={saved} fields={fields} sorts={[{ key: "due", label: t("Date promise") }, { key: "created", label: t("Date de commande") }]}
            searchLabel={t("Nom du client ou C-2026-…")} groupInList />
          {cap !== null && (
            <p className="alert" role="status" data-production-capped>
              {t("Plus de {n} commandes à l'atelier : seules les {n} promises le plus tôt sont listées et comptées.", { n: cap })}
            </p>
          )}
          {items.length === 0 ? (
            <ViewEmpty nav={nav} title={any ? t("Aucune commande ne correspond.") : t("Aucune commande à fabriquer.")} />
          ) : (
            <ViewTable
              nav={nav}
              caption={t("Commandes à l'atelier")}
              rows={items}
              sections={query.group ? sections.map((s) => ({ key: s.key, title: <span className="text-[13px] font-semibold">{title(s)}</span>, meta: meta(s), rows: s.rows })) : undefined}
              rowKey={(o) => o.id}
              href={(o) => (open ? `/admin/orders/${o.number}` : null)}
              select={move ? select : undefined}
              selectable={(o) => !!stageOf(o.stage).next}
              columns={[
                {
                  key: "number",
                  label: t("Commande"),
                  cell: (o) => (
                    <span className="flex flex-col gap-0.5" data-card={o.number} data-late={o.promised === "overdue" ? "1" : undefined}>
                      <span className="whitespace-nowrap tabular-nums">{o.number}</span>
                      {/* on a phone the other columns are hidden: what matters goes under the number */}
                      <span className="flex flex-col items-start gap-1 text-sm font-normal md:hidden">
                        <span className="[overflow-wrap:anywhere]">{o.client}</span>
                        <span className="text-xs text-[var(--color-text-secondary)]">
                          {[pieces(o), o.stepsN > 0 && t("{done} étapes sur {n}", { done: o.doneN, n: o.stepsN })].filter(Boolean).join(" · ")}
                        </span>
                        {query.group !== "stage" && stage(o)}
                        {due(o)}
                      </span>
                    </span>
                  ),
                },
                {
                  key: "client",
                  label: t("Client"),
                  hideOnPhone: true,
                  cell: (o) => (
                    <>
                      <span className="[overflow-wrap:anywhere]">{o.client}</span>
                      <span className="block text-xs text-[var(--color-text-secondary)]">
                        {pieces(o)}{o.itemsN > 1 ? `, ${t("{n} pièces", { n: o.itemsN })}` : ""}
                      </span>
                    </>
                  ),
                },
                { key: "stage", label: t("Étape"), hideOnPhone: true, cell: stage },
                { key: "progress", label: t("Avancement"), hideOnPhone: true, cell: progress },
                { key: "due", label: t("Date promise"), sort: "due", hideOnPhone: true, cell: due },
                ...(move ? [
                {
                  key: "next",
                  label: t("Étape suivante"),
                  numeric: true,
                  cell: (o) => {
                    const { next, move } = stageOf(o.stage);
                    // above the row's link, which covers the whole row
                    return next && <div className="relative z-[1] flex justify-end"><BoardMove id={o.id} version={o.version} next={next} due={o.due ?? ""} label={move!} /></div>;
                  },
                },
                ] satisfies ViewColumn<WorkItem>[] : []),
              ]}
            />
          )}
        </>
      )}
    </div>
  );
}
