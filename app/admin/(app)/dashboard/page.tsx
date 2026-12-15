import { adminT } from "@/lib/admin/lang-server";
import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { formatDay } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { PERIODS, type PeriodKind, bucketLabel, change, periodLabel, previous, rate } from "@/lib/dashboard/period";
import { CITY_LABEL, CLIENT_LABEL, DIM, type Dim, SOURCE_LABEL, VISIT_SOURCE, days, funnelSteps, hours, label, margin, methodLabel, siteSteps, valueLabel } from "@/lib/dashboard/report";
import { formatMAD } from "@/lib/money";
import { type Unit, qtyLabel } from "@/lib/stock/bom";
import { Bars, Csv, Stat } from "./Charts";
import { Funnel, type Point, ReceivedTrend, ReplyRing, RequestsOrders } from "./Viz";
import { type Query, keep, load, loadSite } from "./data";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Tableau de bord") };
}

const DIMS: Dim[] = ["shape", "size", "frame", "glass", "option"];

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Query> }) {
  const t = await adminT();
  await requireCan("reports.read");
  const q = await searchParams;
  const { period, data: d, error } = await load(q);
  if (error) console.error("[dashboard] figures", error);
  const before = previous(period);
  const [prev, site] = d ? await Promise.all([load(q, before.from, before.to).then((r) => r.data), loadSite(period.from, period.to)]) : [null, null];
  const stats = site && site !== "failed" ? site : null;
  const k = keep(period);
  const csv = (part?: string) => `/admin/dashboard/export?${part ? `part=${part}&` : ""}${k}`;
  const chip = (v: PeriodKind) => (
    <li key={v}><Link className="chip" href={`/admin/dashboard?p=${v}`} aria-current={period.kind === v ? "page" : undefined}>{t(PERIODS[v])}</Link></li>
  );

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("Tableau de bord")}</h1>
          <p className="meta" data-period={`${period.from}/${period.to}`}>{periodLabel(period.from, period.to, t.lang)}</p>
        </div>
        {d && <a className="btn btn-quiet btn-small" href={csv()} download data-csv-all>{t("Tout exporter (CSV)")}</a>}
      </header>

      <div className="period-bar">
        <nav aria-label={t("Période")}>
          <ul className="row chips">{(["week", "month", "year"] as const).map(chip)}</ul>
        </nav>
        <form className="period-custom" action="/admin/dashboard" data-period-form>
          <input type="hidden" name="p" value="custom" />
          <label className="field"><span>{t("Du")}</span><input type="date" name="from" defaultValue={period.from} required /></label>
          <label className="field"><span>{t("Au")}</span><input type="date" name="to" defaultValue={period.to} required /></label>
          <button className="btn btn-quiet btn-small" aria-current={period.kind === "custom" ? "page" : undefined}>{t("Voir")}</button>
        </form>
      </div>
      {period.error && <p className="alert alert-bad" role="alert" data-period-error>{t(period.error)} {t("Voici ce mois-ci.")}</p>}
      {d?.demo && <p className="alert alert-note" role="status" data-demo-note>{t("La semaine de démonstration est chargée : ses chiffres sont comptés ici. Retirez-la dans Réglages avant de lire les vrais chiffres.")}</p>}

      {!d ? (
        <p className="alert alert-bad" role="alert">{t("Les chiffres n'ont pas pu être lus. Rechargez la page.")}</p>
      ) : (
        <div className="dash">
          <section className="card stack" aria-labelledby="d-money" data-section="money">
            <div className="card-head"><h2 id="d-money">{t("Argent")}</h2><Csv href={csv("money")} label="argent" /></div>
            <div className="stats">
              <Stat id="received" label={t("Encaissé")} value={formatMAD(d.money.received_c)} change={prev && change(d.money.received_c, prev.money.received_c)} />
              <Stat id="confirmed" label={t("Commandes confirmées")} value={formatMAD(d.money.confirmed_c)} change={prev && change(d.money.confirmed_c, prev.money.confirmed_c)} note={t.n(d.money.orders, "{n} commande", "{n} commandes")} />
              <Stat id="quoted" label={t("Devis envoyés")} value={formatMAD(d.money.quoted_c)} change={prev && change(d.money.quoted_c, prev.money.quoted_c)} note={t.n(d.money.quotes, "{n} devis envoyé", "{n} devis envoyés")} />
              <Stat id="to-collect" label={t("Reste à encaisser")} value={formatMAD(d.money.to_collect_c)} note={t("aujourd'hui, toutes commandes ouvertes")} />
              <Stat id="held" label={t("Chez les transporteurs")} value={formatMAD(d.money.held_c)} note={t("contre-remboursement pas encore reversé")} />
            </div>
            {d.money.by_method.length > 0 && (
              <dl className="facts" data-by-method>
                {d.money.by_method.map((x) => <div key={x.method}><dt>{methodLabel(x.method, t)}</dt><dd className="num">{formatMAD(x.c)}</dd></div>)}
              </dl>
            )}
          </section>

          <section className="card stack" aria-labelledby="d-time" data-section="series">
            <div className="card-head"><h2 id="d-time">{t("Dans le temps")}</h2><Csv href={csv("series")} label={t("dans le temps")} /></div>
            {(() => {
              // the period before lines up bucket by bucket (same length, same bucket size)
              const same = prev && prev.series.length === d.series.length;
              const points: Point[] = d.series.map((x, i) => ({
                label: bucketLabel(x.from, d.bucket, t.lang), from: x.from, requests: x.requests, orders: x.orders,
                received_c: x.received_c, before_c: same ? prev.series[i].received_c : null,
              }));
              return (
                <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
                  <ReceivedTrend points={points} total={d.money.received_c} hasBefore={!!same} />
                  <RequestsOrders points={points} />
                </div>
              );
            })()}
          </section>

          <section className="card stack" aria-labelledby="d-funnel" data-section="funnel">
            <div className="card-head"><h2 id="d-funnel">{t("Des demandes aux livraisons")}</h2><Csv href={csv("funnel")} label="parcours" /></div>
            {stats ? (
              <div className="stack-s" data-site-funnel>
                <div className="card-head"><h3 className="label">{t("Sur le site")}</h3><Csv href={csv("site")} label="site" /></div>
                <Bars max={stats.visits} rows={siteSteps(stats, t).map((x) => ({ key: x.key, label: x.label, value: x.n, note: x.rate != null ? `${x.rate} %` : undefined }))} />
                <h3 className="label">{t("Dans l'atelier")}</h3>
              </div>
            ) : (
              <p className="meta" data-site-off>{site === "failed" ? t("Les statistiques du site n'ont pas répondu : rechargez la page dans un moment.") : t("Les visites du site s'ajouteront ici quand les statistiques du site seront branchées (Réglages, Services).")}</p>
            )}
            <p className="meta">{t("Les demandes arrivées sur la période, et jusqu'où chacune est allée.")}</p>
            <Funnel steps={funnelSteps(d.funnel, t)} />
          </section>

          <section className="card stack" aria-labelledby="d-speed" data-section="speed">
            <div className="card-head"><h2 id="d-speed">{t("Délais")}</h2><Csv href={csv("speed")} label={t("délais")} /></div>
            <div className="stats">
              <Stat id="reply" label={t("Première réponse")} value={hours(d.speed.reply_h, t)} note={d.speed.replied ? t("{n} sur {of} en moins de 24 h", { n: d.speed.reply_24h, of: d.speed.replied }) : t("aucune réponse sur la période")} />
              <Stat id="to-quote" label={t("Demande à devis")} value={days(d.speed.quote_d, t)} />
              <Stat id="to-delivery" label={t("Commande à livraison")} value={days(d.speed.delivery_d, t)} />
            </div>
            <ReplyRing within={d.speed.reply_24h} of={d.speed.replied} />
            <h3 className="label">{t("Commandes en retard aujourd'hui")}{d.speed.late.length ? <span className="count">{d.speed.late.length}</span> : null}</h3>
            {d.speed.late.length ? (
              <ul className="today-list" data-late>
                {d.speed.late.map((l) => (
                  <li key={l.number}>
                    <Link className="today-row" href={`/admin/orders/${l.number}`} data-late-order={l.number}>
                      <span className="who"><strong>{l.client}</strong><span className="meta">{l.number}</span></span>
                      <span className="age late"><AlertTriangle aria-hidden="true" className="inline-icon" />{t("prévue le {date}", { date: formatDay(l.due_on) })}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="meta" data-late-none>{t("Aucune commande en retard.")}</p>}
          </section>

          <section className="card stack" aria-labelledby="d-sells" data-section="sells">
            <div className="card-head"><h2 id="d-sells">{t("Ce qui se vend")}</h2><Csv href={csv("sells")} label={t("ce qui se vend")} /></div>
            <p className="meta">{t("Miroirs commandés sur la période (dessinés au configurateur), et combien ont été demandés.")}</p>
            {d.sells.items.length === 0 ? <p className="meta" data-sells-none>{t("Aucun miroir du configurateur sur la période.")}</p> : (
              <div className="sells">
                {DIMS.map((dim) => {
                  const rows = d.sells.items.filter((x) => x.dim === dim);
                  if (!rows.length) return null;
                  return (
                    <div key={dim} data-dim={dim}>
                      <h3 className="label">{t(DIM[dim])}</h3>
                      <Bars rows={rows.slice(0, 6).map((x) => ({ key: x.key, label: valueLabel(dim, x.key, t), value: x.sold, note: t.n(x.asked, "· {n} demandé", "· {n} demandés") }))} />
                    </div>
                  );
                })}
              </div>
            )}
            <div className="sells">
              <div data-dim="clients">
                <h3 className="label">{t("Particuliers et professionnels")}</h3>
                {d.sells.clients.length ? <Bars rows={d.sells.clients.map((x) => ({ key: x.kind, label: label(CLIENT_LABEL, x.kind, t), value: x.orders, note: formatMAD(x.c) }))} /> : <p className="meta">{t("Aucune commande.")}</p>}
              </div>
              <div data-dim="cities">
                <h3 className="label">{t("Oujda et ailleurs")}</h3>
                {d.sells.cities.length ? <Bars rows={d.sells.cities.map((x) => ({ key: x.city, label: label(CITY_LABEL, x.city, t), value: x.orders, note: formatMAD(x.c) }))} /> : <p className="meta">{t("Aucune commande.")}</p>}
              </div>
            </div>
          </section>

          <section className="card stack" aria-labelledby="d-sources" data-section="sources">
            <div className="card-head"><h2 id="d-sources">{t("D'où viennent les demandes")}</h2><Csv href={csv("sources")} label="sources" /></div>
            {d.sources.length ? (
              <Bars rows={d.sources.map((x) => {
                const r = rate(x.ordered, x.requests);
                return { key: x.source, label: label(SOURCE_LABEL, x.source, t), value: x.requests, note: `${t.n(x.ordered, "· {n} commande", "· {n} commandes")}${r != null ? ` (${r} %)` : ""}` };
              })} />
            ) : <p className="meta">{t("Aucune demande sur la période.")}</p>}
            {stats && (
              <div className="sells" data-site-sources>
                <div>
                  <h3 className="label">{t("Visites du site")}</h3>
                  {stats.sources.length ? <Bars rows={stats.sources.map((x) => ({ key: x.source, label: label(VISIT_SOURCE, x.source, t), value: x.visits }))} /> : <p className="meta">{t("Aucune visite.")}</p>}
                </div>
                <div>
                  <h3 className="label">{t("Pages les plus vues")}</h3>
                  {stats.pages.length ? <Bars rows={stats.pages.map((x) => ({ key: x.page, label: x.page, value: x.views }))} /> : <p className="meta">{t("Aucune page vue.")}</p>}
                </div>
              </div>
            )}
          </section>

          <section className="card stack" aria-labelledby="d-staff" data-section="staff">
            <div className="card-head"><h2 id="d-staff">{t("Équipe")}</h2><Csv href={csv("staff")} label={t("équipe")} /></div>
            {d.staff.length ? (
              <div className="table-wrap">
                <table className="dash-table" data-staff>
                  <thead><tr><th scope="col">{t("Personne")}</th><th scope="col" className="num">{t("Réponses")}</th><th scope="col" className="num">{t("Premières réponses")}</th><th scope="col" className="num">{t("Délai moyen")}</th></tr></thead>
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
            ) : <p className="meta">{t("Personne n'a répondu à une demande sur la période.")}</p>}
          </section>

          <section className="card stack" aria-labelledby="d-stock" data-section="stock">
            <div className="card-head"><h2 id="d-stock">{t("Stock et marge")}</h2><Csv href={csv("stock")} label={t("stock et marge")} /></div>
            {(() => {
              const mg = margin(d.stock);
              return (
                <div className="stats">
                  <Stat id="sales" label={t("Ventes")} value={formatMAD(d.stock.sales_c)} note={t.n(d.stock.orders, "{n} commande", "{n} commandes")} />
                  <Stat id="cost" label={t("Coût matière")} value={formatMAD(d.stock.cost_c)} note={d.stock.unpriced ? t.n(d.stock.unpriced, "{n} matière sans prix", "{n} matières sans prix") : undefined} />
                  <Stat id="margin" label={t("Marge sur matière")} value={mg ? formatMAD(mg.c) : "–"} note={mg ? (mg.pct != null ? t("{pct} % des ventes", { pct: mg.pct }) : undefined) : t("aucune commande avec ses matières")} />
                </div>
              );
            })()}
            <h3 className="label">{t("Sous le minimum")}{d.stock.low.length ? <span className="count">{d.stock.low.length}</span> : null}</h3>
            {d.stock.low.length ? (
              <ul className="po-lines" data-dash-low>
                {d.stock.low.map((l) => (
                  <li key={l.name}><span>{l.name}</span><span className="meta">{t("{have} pour {min} minimum", { have: qtyLabel(Number(l.available), l.unit as Unit, t), min: qtyLabel(Number(l.min), l.unit as Unit, t) })}</span></li>
                ))}
              </ul>
            ) : <p className="meta">{t("Tout le stock est au-dessus du minimum.")}</p>}
            <Link className="link" href="/admin/stock">{t("Voir le stock")}</Link>
          </section>
        </div>
      )}
    </>
  );
}
