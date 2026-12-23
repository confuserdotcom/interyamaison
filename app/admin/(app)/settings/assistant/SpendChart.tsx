"use client";
import { useT } from "@/app/admin/Providers";
import { Bar } from "@/components/admin/charts/bar";
import { BarChart } from "@/components/admin/charts/bar-chart";
import { BarXAxis } from "@/components/admin/charts/bar-x-axis";
import { Grid } from "@/components/admin/charts/grid";
import { ChartTooltip } from "@/components/admin/charts/tooltip";

type Day = { label: string; usd: number; mad: string; dollars: string };

/** the last 30 days, one bar a day; same look and rules as the dashboard's charts (dashboard/Viz.tsx) */
export function SpendChart({ days, total }: { days: Day[]; total: string }) {
  const t = useT();
  const spent = days.filter((d) => d.usd > 0);
  return (
    <figure className="stack-s" data-chart="assistant-days">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2>{t("Jour par jour")}</h2>
        <span className="text-xs text-[var(--color-text-secondary)]">
          <strong className="num text-[var(--color-text-primary)]" data-chart-total="assistant">{total}</strong> {t("en 30 jours")}
        </span>
      </figcaption>
      <div role="img" aria-label={t("Dépenses par jour : {list}", { list: spent.map((d) => `${d.label} ${d.mad}`).join(", ") })}>
        <BarChart data={days} xDataKey="label" aspectRatio="5 / 1" className="max-sm:!aspect-[2/1]" margin={{ top: 8, right: 8, bottom: 28, left: 8 }} barGap={0.3}>
          <Grid horizontal />
          <Bar dataKey="usd" fill="var(--chart-1)" lineCap="round" />
          <BarXAxis maxLabels={{ base: 4, sm: 6, lg: 10 }} />
          <ChartTooltip rows={(p) => [{ color: "var(--chart-1)", label: String(p.label), value: `${p.mad} (${p.dollars})` }]} />
        </BarChart>
      </div>
      <details className="chart-table">
        <summary>{t("Voir les chiffres")}</summary>
        <table>
          <thead><tr><th scope="col">{t("Jour")}</th><th scope="col" className="num">{t("Dirhams")}</th><th scope="col" className="num">{t("Dollars")}</th></tr></thead>
          <tbody>
            {spent.toReversed().map((d) => <tr key={d.label}><th scope="row">{d.label}</th><td className="num">{d.mad}</td><td className="num">{d.dollars}</td></tr>)}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
