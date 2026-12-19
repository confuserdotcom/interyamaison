import { adminT } from "@/lib/admin/lang-server";
import { AlertTriangle, Download } from "lucide-react";
import Link from "next/link";
import { formatDay } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { PERIODS, type PeriodKind, bucketLabel, periodLabel, previous, rate } from "@/lib/dashboard/period";
import { CITY_LABEL, CLIENT_LABEL, DIM, type Dashboard, type Dim, SOURCE_LABEL, VISIT_SOURCE, foldSources, days, funnelSteps, hours, label, margin, methodLabel, siteSteps, valueLabel } from "@/lib/dashboard/report";
import { figures, readTab } from "@/lib/dashboard/tabs";
import { formatMAD } from "@/lib/money";
import { type Unit, qtyLabel } from "@/lib/stock/bom";
import { Bars, FigureTile, Panel, Stat } from "./Charts";
import { DashTabs } from "./DashTabs";
import { type Point, ReceivedTrend, ReplyRing, RequestsOrders } from "./Viz";
import { type Query, keep, load, loadSite } from "./data";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Tableau de bord") };
}

const DIMS: Dim[] = ["shape", "size", "frame", "glass", "option"];
/** a tab fits one screen: long lists stop here and say where the rest is */
const TOP = 4;
const ROWS = 6;

type T = Awaited<ReturnType<typeof adminT>>;

/**
 * The manager's figures on one screen (CON-187): six of them on top, each opening the list behind
 * it, then four tabs. The period and the tab live in the address; only the open tab is rendered.
 */
export default async function DashboardPage({ searchParams }: { searchParams: Promise<Query & { tab?: string }> }) {
  const t = await adminT();
  await requireCan("reports.read");
  const q = await searchParams;
  const tab = readTab(q.tab);
  const { period, data: d, error } = await load(q);
  if (error) console.error("[dashboard] figures", error);
  const before = previous(period);
  const [was, site] = d
    ? await Promise.all([load(q, before.from, before.to), tab === "sales" ? loadSite(period.from, period.to) : null])
    : [null, null];
  // without the period before, the figures still show, only with nothing to compare
  if (was?.error) console.error("[dashboard] period before", was.error);
  const prev = was?.data ?? null;
  const k = keep(period);
  const chip = (v: PeriodKind) => (
    <li key={v}><Link className="chip" href={`/admin/dashboard?p=${v}&tab=${tab}`} aria-current={period.kind === v ? "page" : undefined}>{t(PERIODS[v])}</Link></li>
  );

  return (
    <div className="dash">
      <header className="page-head">
        <div>
          <h1>{t("Tableau de bord")}</h1>
          <p className="meta" data-period={`${period.from}/${period.to}`}>{periodLabel(period.from, period.to, t.lang)}</p>
        </div>
        <div className="period-bar">
          <nav aria-label={t("Période")}>
            <ul className="row chips">{(["week", "month", "year"] as const).map(chip)}</ul>
          </nav>
          <form className="period-custom" action="/admin/dashboard" data-period-form>
            <input type="hidden" name="p" value="custom" />
            <input type="hidden" name="tab" value={tab} />
            <label className="field"><span>{t("Du")}</span><input type="date" name="from" defaultValue={period.from} key={period.from} required /></label>
            <label className="field"><span>{t("Au")}</span><input type="date" name="to" defaultValue={period.to} key={period.to} required /></label>
            <button className="btn btn-quiet btn-small" aria-current={period.kind === "custom" ? "page" : undefined}>{t("Voir")}</button>
          </form>
        </div>
      </header>
      {period.error && <p className="alert alert-bad" role="alert" data-period-error>{t(period.error)} {t("Voici ce mois-ci.")}</p>}
      {d?.demo && <p className="alert alert-note" role="status" data-demo-note>{t("La semaine de démonstration est comptée ici. Retirez-la dans Réglages avant de lire les vrais chiffres.")}</p>}

      {!d ? (
        <p className="alert alert-bad" role="alert">{t("Les chiffres n'ont pas pu être lus. Rechargez la page.")}</p>
      ) : (
        <>
          <ul className="figures" aria-label={t("Chiffres de la période")} data-figures>
            {figures(d, prev, t).map((f) => <FigureTile key={f.id} f={f} />)}
          </ul>
          <div className="dash-bar">
            <DashTabs active={tab} period={k} />
            <a className="btn btn-quiet btn-small" href={`/admin/dashboard/export?${k}&tab=${tab}`} download data-csv>
              <Download aria-hidden="true" />{t("Exporter (CSV)")}
            </a>
          </div>
          <div className="dash-tab" data-tab-panel={tab}>
            {tab === "sales" && <Sales d={d} prev={prev} site={site} t={t} />}
            {tab === "sells" && <Sells d={d} t={t} />}
            {tab === "speed" && <Speed d={d} t={t} />}
            {tab === "stock" && <Stock d={d} t={t} />}
          </div>
        </>
      )}
    </div>
  );
}

function Sales({ d, prev, site, t }: { d: Dashboard; prev: Dashboard | null; site: Awaited<ReturnType<typeof loadSite>>; t: T }) {
  // the period before lines up bucket by bucket (same length, same bucket size)
  const same = prev && prev.series.length === d.series.length;
  const points: Point[] = d.series.map((x, i) => ({
    label: bucketLabel(x.from, d.bucket, t.lang), from: x.from, requests: x.requests, orders: x.orders,
    received_c: x.received_c, before_c: same ? prev.series[i].received_c : null,
  }));
  const stats = site && site !== "failed" ? site : null;
  // short on screen, the whole sentence for a screen reader
  const step = (r: number | null) => (r != null ? <>{r} %<span className="sr-only"> {t("de l'étape d'avant")}</span></> : undefined);
  return (
    <>
      <div className="dash-two">
        <Panel id="received"><ReceivedTrend points={points} total={d.money.received_c} hasBefore={!!same} /></Panel>
        <Panel id="requests-orders"><RequestsOrders points={points} /></Panel>
      </div>
      <div className="dash-three">
        <Panel id="funnel" title={t("Des demandes aux livraisons")}>
          {d.funnel.requests
            ? <Bars max={d.funnel.requests} rows={funnelSteps(d.funnel, t).map((s) => ({ key: s.key, label: s.label, value: s.n, note: step(s.rate) }))} />
            : <p className="meta" data-empty="funnel">{t("Aucune demande sur la période.")}</p>}
        </Panel>
        <Panel id="sources" title={t("D'où viennent les demandes")}>
          {d.sources.length ? (
            <Bars rows={foldSources(d.sources).map((x) => {
              const r = rate(x.ordered, x.requests);
              return { key: x.source, label: label(SOURCE_LABEL, x.source, t), value: x.requests, note: `${t.n(x.ordered, "· {n} commande", "· {n} commandes")}${r != null ? ` (${r} %)` : ""}` };
            })} />
          ) : <p className="meta" data-empty="sources">{t("Aucune demande sur la période.")}</p>}
          {!stats && <p className="meta" data-site-off>{site === "failed" ? t("Les statistiques du site n'ont pas répondu : rechargez la page dans un moment.") : t("Les visites du site s'ajouteront ici quand les statistiques du site seront branchées (Réglages, Services).")}</p>}
        </Panel>
        <Panel id="money" title={t("Paiements et devis")}>
          <dl className="facts facts-tight">
            {d.money.by_method.map((x) => <div key={x.method} data-method={x.method}><dt>{methodLabel(x.method, t)}</dt><dd className="num">{formatMAD(x.c)}</dd></div>)}
            <div data-fact="quoted"><dt>{t("Devis envoyés")}<span className="meta"> · {d.money.quotes}</span></dt><dd className="num">{formatMAD(d.money.quoted_c)}</dd></div>
            <div data-fact="held"><dt>{t("Chez les transporteurs (aujourd'hui)")}</dt><dd className="num">{formatMAD(d.money.held_c)}</dd></div>
          </dl>
        </Panel>
      </div>
      {stats && (
        <details className="card dash-panel" data-section="site">
          <summary>{t("Sur le site")}<span className="meta"> · {t.n(stats.visits, "{n} visite", "{n} visites")}</span></summary>
          <div className="dash-three">
            <div data-site-funnel>
              <h3 className="label">{t("Jusqu'à la demande")}</h3>
              <Bars max={stats.visits} rows={siteSteps(stats, t).map((x) => ({ key: x.key, label: x.label, value: x.n, note: step(x.rate) }))} />
            </div>
            <div data-site-sources>
              <h3 className="label">{t("Visites du site")}</h3>
              {stats.sources.length ? <Bars rows={stats.sources.map((x) => ({ key: x.source, label: label(VISIT_SOURCE, x.source, t), value: x.visits }))} /> : <p className="meta">{t("Aucune visite.")}</p>}
            </div>
            <div data-site-pages>
              <h3 className="label">{t("Pages les plus vues")}</h3>
              {stats.pages.length ? <Bars rows={stats.pages.map((x) => ({ key: x.page, label: x.page, value: x.views }))} /> : <p className="meta">{t("Aucune page vue.")}</p>}
            </div>
          </div>
        </details>
      )}
    </>
  );
}

function Sells({ d, t }: { d: Dashboard; t: T }) {
  const dims = DIMS.map((dim) => ({ dim, rows: d.sells.items.filter((x) => x.dim === dim) })).filter((x) => x.rows.length);
  const cut = dims.some((x) => x.rows.length > TOP);
  return (
    <section className="card dash-panel" aria-labelledby="d-sells" data-section="sells">
      <h2 id="d-sells">{t("Ce qui se vend")}</h2>
      {dims.length === 0
        ? <p className="meta" data-empty="sells">{t("Aucun miroir du configurateur sur la période.")}</p>
        : <p className="meta">{t("Miroirs commandés sur la période (dessinés au configurateur), et combien ont été demandés.")}{cut && ` ${t("Les {n} premiers de chaque ; tout est dans l'export.", { n: TOP })}`}</p>}
      <div className="sells">
        {dims.map(({ dim, rows }) => (
          <div key={dim} data-dim={dim}>
            <h3 className="label">{t(DIM[dim])}</h3>
            <Bars rows={rows.slice(0, TOP).map((x) => ({ key: x.key, label: valueLabel(dim, x.key, t), value: x.sold, note: t.n(x.asked, "· {n} demandé", "· {n} demandés") }))} />
          </div>
        ))}
        <div data-dim="clients">
          <h3 className="label">{t("Particuliers et professionnels")}</h3>
          {d.sells.clients.length ? <Bars rows={d.sells.clients.map((x) => ({ key: x.kind, label: label(CLIENT_LABEL, x.kind, t), value: x.orders, note: `· ${formatMAD(x.c)}` }))} /> : <p className="meta" data-empty="clients">{t("Aucune commande.")}</p>}
        </div>
        <div data-dim="cities">
          <h3 className="label">{t("Oujda et ailleurs")}</h3>
          {d.sells.cities.length ? <Bars rows={d.sells.cities.map((x) => ({ key: x.city, label: label(CITY_LABEL, x.city, t), value: x.orders, note: `· ${formatMAD(x.c)}` }))} /> : <p className="meta" data-empty="cities">{t("Aucune commande.")}</p>}
        </div>
      </div>
    </section>
  );
}

function Speed({ d, t }: { d: Dashboard; t: T }) {
  const { late } = d.speed;
  return (
    <div className="dash-three">
      <Panel id="speed" title={t("Délais moyens")}>
        {d.speed.replied
          ? <ReplyRing within={d.speed.reply_24h} of={d.speed.replied} />
          : <p className="meta" data-empty="reply">{t("Aucune réponse sur la période.")}</p>}
        <div className="stats">
          <Stat id="to-quote" label={t("Demande à devis")} value={days(d.speed.quote_d, t)} />
          <Stat id="to-delivery" label={t("Commande à livraison")} value={days(d.speed.delivery_d, t)} />
        </div>
      </Panel>
      <Panel id="late" title={t("Commandes en retard aujourd'hui")}>
        {late.length ? (
          <>
            <ul className="today-list" data-late>
              {late.slice(0, ROWS).map((l) => (
                <li key={l.number}>
                  <Link className="today-row" href={`/admin/orders/${l.number}`} data-late-order={l.number}>
                    <span className="who"><strong>{l.client}</strong><span className="meta">{l.number}</span></span>
                    <span className="age late"><AlertTriangle aria-hidden="true" className="inline-icon" />{t("prévue le {date}", { date: formatDay(l.due_on) })}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {late.length > ROWS && <Link className="link dash-more" href="/admin/orders?f=promised:overdue" data-late-all>{t("Voir les {n} commandes en retard", { n: late.length })}</Link>}
          </>
        ) : <p className="meta" data-empty="late">{t("Aucune commande en retard.")}</p>}
      </Panel>
      <Panel id="staff" title={t("Équipe")}>
        {d.staff.length ? (
          <div className="table-wrap">
            <table className="dash-table" data-staff>
              <thead><tr><th scope="col">{t("Nom")}</th><th scope="col" className="num">{t("Réponses")}</th><th scope="col" className="num">{t("Premières")}</th><th scope="col" className="num">{t("Délai moyen")}</th></tr></thead>
              <tbody>
                {d.staff.map((x) => (
                  <tr key={x.id} data-staff-row={x.id}>
                    <th scope="row">{x.name}</th>
                    <td className="num">{x.replies}</td>
                    <td className="num">{x.first}</td>
                    <td className="num">{hours(x.reply_h, t)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="meta" data-empty="staff">{t("Personne n'a répondu à une demande sur la période.")}</p>}
      </Panel>
    </div>
  );
}

function Stock({ d, t }: { d: Dashboard; t: T }) {
  const mg = margin(d.stock), { low } = d.stock;
  return (
    <div className="dash-two">
      <Panel id="stock" title={t("Marge sur matière")}>
        {d.stock.orders ? (
          <dl className="facts facts-tight">
            <div data-fact="sales"><dt>{t("Ventes")}<span className="meta"> · {t.n(d.stock.orders, "{n} commande", "{n} commandes")}</span></dt><dd className="num">{formatMAD(d.stock.sales_c)}</dd></div>
            <div data-fact="cost"><dt>{t("Coût matière")}{d.stock.unpriced > 0 && <span className="meta"> · {t.n(d.stock.unpriced, "{n} matière sans prix", "{n} matières sans prix")}</span>}</dt><dd className="num">{formatMAD(d.stock.cost_c)}</dd></div>
            <div data-fact="margin"><dt>{t("Marge sur matière")}<span className="meta"> · {mg ? mg.pct != null && t("{pct} % des ventes", { pct: mg.pct }) : t("aucune commande avec ses matières")}</span></dt><dd className="num"><strong>{mg ? formatMAD(mg.c) : "–"}</strong></dd></div>
          </dl>
        ) : <p className="meta" data-empty="stock">{t("Pas encore de ventes sur la période.")}</p>}
      </Panel>
      <Panel id="low" title={t("Sous le minimum")}>
        {low.length ? (
          <ul className="po-lines" data-dash-low>
            {low.slice(0, ROWS).map((l) => (
              <li key={l.name}><span>{l.name}</span><span className="meta">{t("{have} pour {min} minimum", { have: qtyLabel(Number(l.available), l.unit as Unit, t), min: qtyLabel(Number(l.min), l.unit as Unit, t) })}</span></li>
            ))}
          </ul>
        ) : <p className="meta" data-empty="low">{t("Tout le stock est au-dessus du minimum.")}</p>}
        <Link className="link dash-more" href={low.length ? "/admin/stock?f=level:low" : "/admin/stock"}>{low.length > ROWS ? t("Voir les {n} matériaux sous le minimum", { n: low.length }) : t("Voir le stock")}</Link>
      </Panel>
    </div>
  );
}
