"use client";
import { useT } from "@/app/admin/Providers";
import { curveMonotoneX } from "d3-shape";
import { Area } from "@/components/admin/charts/area";
import { AreaChart } from "@/components/admin/charts/area-chart";
import { Bar } from "@/components/admin/charts/bar";
import { BarChart } from "@/components/admin/charts/bar-chart";
import { BarXAxis } from "@/components/admin/charts/bar-x-axis";
import { Grid } from "@/components/admin/charts/grid";
import { Ring } from "@/components/admin/charts/ring";
import { RingChart } from "@/components/admin/charts/ring-chart";
import { ChartTooltip } from "@/components/admin/charts/tooltip";
import { XAxis } from "@/components/admin/charts/x-axis";
import { formatMAD } from "@/lib/money";

/*
 * The dashboard's charts (Bklit, ADR 0004). Built by the server page from figures it already
 * read; nothing here fetches. Rules from the dataviz method:
 * - one measure per axis (money and counts never share a chart);
 * - brass = the measure the chart is about, blue = the second series, gray = the period before;
 * - a legend for two series or more, and every chart keeps its numbers in a table under
 *   "Voir les chiffres", so nothing is told by colour alone.
 */

const BRASS = "var(--chart-1)";
const BLUE = "var(--chart-2)";
const PREVIOUS = "var(--chart-previous)";
/** low and wide: two charts side by side and a row of cards under them fit one screen */
const WIDE = "5 / 1";
const MARGIN = { top: 8, right: 8, bottom: 28, left: 8 };

export type Point = { label: string; from: string; requests: number; orders: number; received_c: number; before_c: number | null };

/** the card's title, and what each colour is with its total: one line instead of three */
function Caption({ id, title, items }: { id: string; title: string; items: LegendItem[] }) {
  return (
    <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id={id}>{title}</h2>
      <Legend items={items} />
    </figcaption>
  );
}

/** a chart with nothing to draw: its title and a sentence */
const Empty = ({ id, title, text }: { id: string; title: string; text: string }) => (
  <div className="stack-s"><h2 id={`d-${id}`}>{title}</h2><p className="meta" data-empty={id}>{text}</p></div>
);

type LegendItem = { label: string; color: string; dashed?: boolean; total?: string; key?: string };
function Legend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-text-secondary)]">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <svg aria-hidden="true" width="16" height="8" className="shrink-0">
            {i.dashed
              ? <line x1="0" y1="4" x2="16" y2="4" stroke={i.color} strokeWidth="2" strokeDasharray="3 3" />
              : <rect x="0" y="1" width="16" height="6" rx="2" fill={i.color} />}
          </svg>
          {i.total != null && <strong className="num text-[var(--color-text-primary)]" data-chart-total={i.key}>{i.total}</strong>}
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  const t = useT();
  return (
    <details className="chart-table">
      <summary>{t("Voir les chiffres")}</summary>
      <table>
        <thead><tr>{head.map((h, i) => <th key={h} scope="col" className={i ? "num" : undefined}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r[0])}>{r.map((c, i) => i ? <td key={i} className="num">{c}</td> : <th key={i} scope="row">{c}</th>)}</tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/**
 * Money received over time, against the same days of the period before (gray dashes).
 * One bucket is not a trend: then the figure above says it all and only the table stays. Nothing
 * received at all is a sentence, not an empty pair of axes.
 */
export function ReceivedTrend({ points, total, hasBefore }: { points: Point[]; total: number; hasBefore: boolean }) {
  const t = useT();
  if (!points.some((p) => p.received_c)) return <Empty id="received" title={t("Encaissé")} text={t("Rien d'encaissé sur la période.")} />;
  const data = points.map((p) => ({ date: new Date(`${p.from}T12:00:00`), received: p.received_c / 100, before: (p.before_c ?? 0) / 100, label: p.label, p }));
  return (
    <figure className="stack-s" data-chart="received">
      <Caption id="d-received" title={t("Encaissé")} items={[
        { key: "received", total: formatMAD(total), label: t("cette période"), color: BRASS },
        ...(hasBefore && points.length > 1 ? [{ label: t("période d'avant"), color: PREVIOUS, dashed: true }] : []),
      ]} />
      {points.length > 1 && (
          <div role="img" aria-label={t("Encaissé : {list}", { list: points.map((p) => `${p.label} ${formatMAD(p.received_c)}`).join(", ") })}>
            <AreaChart data={data} aspectRatio={WIDE} margin={MARGIN}>
              <Grid horizontal />
              {hasBefore && <Area dataKey="before" stroke={PREVIOUS} fill={PREVIOUS} fillOpacity={0} strokeWidth={1.5} dashFromIndex={0} dashArray="4 4" curve={curveMonotoneX} />}
              <Area dataKey="received" stroke={BRASS} fill={BRASS} fillOpacity={0.25} strokeWidth={2} curve={curveMonotoneX} />
              <XAxis />
              <ChartTooltip
                rows={(pt) => {
                  const p = pt.p as Point;
                  return [
                    { color: BRASS, label: p.label, value: formatMAD(p.received_c) },
                    ...(hasBefore ? [{ color: PREVIOUS, label: t("Période d'avant"), value: formatMAD(p.before_c ?? 0) }] : []),
                  ];
                }}
              />
            </AreaChart>
          </div>
      )}
      <Table
        head={hasBefore ? [t("Période"), t("Encaissé"), t("Période d'avant")] : [t("Période"), t("Encaissé")]}
        rows={points.map((p) => hasBefore ? [p.label, formatMAD(p.received_c), formatMAD(p.before_c ?? 0)] : [p.label, formatMAD(p.received_c)])}
      />
    </figure>
  );
}

/** requests and orders side by side per bucket: the same unit (a count), so one axis is honest */
export function RequestsOrders({ points }: { points: Point[] }) {
  const t = useT();
  const req = points.reduce((s, p) => s + p.requests, 0);
  const ord = points.reduce((s, p) => s + p.orders, 0);
  if (!req && !ord) return <Empty id="requests-orders" title={t("Demandes et commandes")} text={t("Aucune demande ni commande sur la période.")} />;
  const data = points.map((p) => ({ label: p.label, requests: p.requests, orders: p.orders }));
  return (
    <figure className="stack-s" data-chart="requests-orders">
      <Caption id="d-requests-orders" title={t("Demandes et commandes")} items={[
        { key: "requests", total: String(req), label: t.n(req, "demande", "demandes"), color: BRASS },
        { key: "orders", total: String(ord), label: t.n(ord, "commande", "commandes"), color: BLUE },
      ]} />
      <div role="img" aria-label={t("Demandes et commandes : {list}", { list: points.map((p) => `${p.label} ${t.n(p.requests, "{n} demande", "{n} demandes")}, ${t.n(p.orders, "{n} commande", "{n} commandes")}`).join(" ; ") })}>
        <BarChart data={data} xDataKey="label" aspectRatio={WIDE} margin={MARGIN} barGap={0.3}>
          <Grid horizontal />
          <Bar dataKey="requests" fill={BRASS} lineCap="round" />
          <Bar dataKey="orders" fill={BLUE} lineCap="round" />
          <BarXAxis />
          <ChartTooltip
            rows={(pt) => [
              { color: BRASS, label: t("Demandes"), value: Number(pt.requests) },
              { color: BLUE, label: t("Commandes"), value: Number(pt.orders) },
            ]}
          />
        </BarChart>
      </div>
      <Table head={[t("Période"), t("Demandes"), t("Commandes")]} rows={points.map((p) => [p.label, p.requests, p.orders])} />
    </figure>
  );
}

/** share of first replies sent within a day: a progress ring, the percent in the middle */
export function ReplyRing({ within, of }: { within: number; of: number }) {
  const t = useT();
  const pct = Math.round((within / of) * 100);
  return (
    <figure className="flex items-center gap-4" data-chart="reply-24h">
      {/* the percent is our own text over the ring: Bklit's RingCenter animates its number with
          NumberFlow, whose server HTML does not match the client's (hydration error) */}
      <div aria-hidden="true" className="relative shrink-0">
        <RingChart data={[{ label: t("En moins de 24 h"), value: within, maxValue: of }]} size={112} strokeWidth={12}>
          <Ring index={0} color={BRASS} />
        </RingChart>
        <span className="num absolute inset-0 grid place-items-center text-lg font-semibold">{pct} %</span>
      </div>
      <figcaption className="text-sm">
        <strong className="num">{t("{n} sur {of}", { n: within, of })}</strong> {t("premières réponses envoyées en moins de 24 h")}
      </figcaption>
    </figure>
  );
}
