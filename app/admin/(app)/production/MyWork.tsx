"use client";
import { Badge } from "@astryxdesign/core/Badge";
import { useState } from "react";
import { useT } from "@/app/admin/Providers";
import { FirstRun, PageHeader } from "@/components/admin/ui";
import { formatDay } from "@/lib/admin/time";
import type { MyOrder, MyWorkList } from "@/lib/production/mine";
import { stageOf } from "@/lib/production/view";
import { Alert } from "../../Alert";
import { WorkItemRow } from "../orders/[number]/WorkCard";

/** the artisan's workshop: each order's pieces and their steps to tick; no client, no price (CON-324) */
export function MyWork({ work, failed }: { work: MyWorkList; failed: boolean }) {
  const t = useT();
  const any = work.todo.length + work.paused.length + work.ready.length > 0;
  const list = (title: string, rows: MyOrder[]) => rows.length > 0 && (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h2 className="text-base font-semibold">{title}</h2>
      {rows.map((o) => <OrderCard key={o.number} o={o} />)}
    </section>
  );
  return (
    <div className="flex flex-col gap-6" data-my-work={work.total}>
      <PageHeader
        title={t("Atelier")}
        subtitle={work.total ? [t.n(work.total, "{n} commande", "{n} commandes"), work.late ? t("{n} en retard", { n: work.late }) : ""].filter(Boolean).join(" · ") : t("Rien à l'atelier")}
      />
      {failed ? (
        <p className="alert alert-bad" role="alert">{t("Une partie de l'atelier n'a pas pu être lue. Rechargez la page.")}</p>
      ) : !any && (
        <FirstRun
          icon="hammer" help="fabriquer" title={t("Aucune commande à fabriquer.")}
          line={t("Une commande confirmée arrive ici, dans « À lancer ». L'atelier la suit étape par étape jusqu'à « Prêtes ».")}
        />
      )}
      {work.total > work.todo.length && (
        <p className="alert" role="status">{t("Seules les {n} commandes promises le plus tôt sont montrées. Les suivantes arrivent quand celles-ci sont prêtes.", { n: work.todo.length })}</p>
      )}
      {list(t("En fabrication"), work.todo.filter((o) => o.status === "in_production"))}
      {list(t("À lancer"), work.todo.filter((o) => o.status === "confirmed"))}
      {list(t("En pause"), work.paused)}
      {list(t("Prêtes"), work.ready)}
    </div>
  );
}

function OrderCard({ o }: { o: MyOrder }) {
  const t = useT();
  const [error, setError] = useState<string>();
  const due = o.due_on ? t("Promise le {date}", { date: formatDay(o.due_on) }) : t("Sans date");
  return (
    <article className="card stack" data-my-order={o.number} data-stage={o.status} aria-label={o.number}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold tabular-nums">{o.number}{o.city && <span className="font-normal text-[var(--color-text-secondary)]">, {o.city}</span>}</span>
        {o.promised === "overdue" ? <Badge variant="error" label={due} /> : <span className="text-sm text-[var(--color-text-secondary)] tabular-nums">{due}</span>}
      </div>
      {o.status === "on_hold" && <p className="meta">{t(stageOf(o.status).label)}</p>}
      {error && <Alert kind="bad">{t(error)}</Alert>}
      {o.items.map((i) => (
        <WorkItemRow
          key={i.id} number={o.number} locked={o.status === "on_hold"} onError={setError} choose={false}
          item={{ ...i, steps: i.steps.map((s) => ({ ...s, who: null, when: null })) }}
        />
      ))}
    </article>
  );
}
