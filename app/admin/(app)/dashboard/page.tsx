import { adminT } from "@/lib/admin/lang-server";
import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { formatDay } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { PERIODS, type PeriodKind, bucketLabel, change, periodLabel, previous, rate } from "@/lib/dashboard/period";
import { CITY_LABEL, CLIENT_LABEL, DIM, type Dim, SOURCE_LABEL, VISIT_SOURCE, days, funnelSteps, hours, margin, methodLabel, siteSteps, valueLabel } from "@/lib/dashboard/report";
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
  await requireCan("reports.read");
  const q = await searchParams;
  const { period, data: d, error } = await load(q);
  const before = previous(period);
  const [prev, site] = d ? await Promise.all([load(q, before.from, before.to).then((r) => r.data), loadSite(period.from, period.to)]) : [null, null];
  const stats = site && site !== "failed" ? site : null;
  const k = keep(period);
  const csv = (part?: string) => `/admin/dashboard/export?${part ? `part=${part}&` : ""}${k}`;
  const chip = (v: PeriodKind) => (
    <li key={v}><Link className="chip" href={`/admin/dashboard?p=${v}`} aria-current={period.kind === v ? "page" : undefined}>{PERIODS[v]}</Link></li>
  );

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Tableau de bord</h1>
          <p className="meta" data-period={`${period.from}/${period.to}`}>{periodLabel(period.from, period.to)}</p>
        </div>
        {d && <a className="btn btn-quiet btn-small" href={csv()} download data-csv-all>Tout exporter (CSV)</a>}
      </header>

      <div className="period-bar">
        <nav aria-label="Période">
          <ul className="row chips">{(["week", "month", "year"] as const).map(chip)}</ul>
        </nav>
        <form className="period-custom" action="/admin/dashboard" data-period-form>
          <input type="hidden" name="p" value="custom" />
          <label className="field"><span>Du</span><input type="date" name="from" defaultValue={period.from} required /></label>
          <label className="field"><span>Au</span><input type="date" name="to" defaultValue={period.to} required /></label>
          <button className="btn btn-quiet btn-small" aria-current={period.kind === "custom" ? "page" : undefined}>Voir</button>
        </form>
      </div>
      {period.error && <p className="alert alert-bad" role="alert" data-period-error>{period.error} Voici ce mois-ci.</p>}
      {d?.demo && <p className="alert alert-note" role="status" data-demo-note>La semaine de démonstration est chargée : ses chiffres sont comptés ici. Retirez-la dans Réglages avant de lire les vrais chiffres.</p>}

      {!d ? (
        <p className="alert alert-bad" role="alert">Les chiffres n&apos;ont pas pu être lus{error?.message ? ` (${error.message})` : ""}. Rechargez la page.</p>
      ) : (
        <div className="dash">
          <section className="card stack" aria-labelledby="d-money" data-section="money">
            <div className="card-head"><h2 id="d-money">Argent</h2><Csv href={csv("money")} label="argent" /></div>
            <div className="stats">
              <Stat id="received" label="Encaissé" value={formatMAD(d.money.received_c)} change={prev && change(d.money.received_c, prev.money.received_c)} />
              <Stat id="confirmed" label="Commandes confirmées" value={formatMAD(d.money.confirmed_c)} change={prev && change(d.money.confirmed_c, prev.money.confirmed_c)} note={`${d.money.orders} commande${d.money.orders > 1 ? "s" : ""}`} />
              <Stat id="quoted" label="Devis envoyés" value={formatMAD(d.money.quoted_c)} change={prev && change(d.money.quoted_c, prev.money.quoted_c)} note={`${d.money.quotes} devis`} />
              <Stat id="to-collect" label="Reste à encaisser" value={formatMAD(d.money.to_collect_c)} note="aujourd'hui, toutes commandes ouvertes" />
              <Stat id="held" label="Chez les transporteurs" value={formatMAD(d.money.held_c)} note="contre-remboursement pas encore reversé" />
            </div>
            {d.money.by_method.length > 0 && (
              <dl className="facts" data-by-method>
                {d.money.by_method.map((x) => <div key={x.method}><dt>{methodLabel(x.method)}</dt><dd className="num">{formatMAD(x.c)}</dd></div>)}
              </dl>
            )}
          </section>

          <section className="card stack" aria-labelledby="d-time" data-section="series">
            <div className="card-head"><h2 id="d-time">Dans le temps</h2><Csv href={csv("series")} label="dans le temps" /></div>
            {(() => {
              // the period before lines up bucket by bucket (same length, same bucket size)
              const same = prev && prev.series.length === d.series.length;
              const points: Point[] = d.series.map((x, i) => ({
                label: bucketLabel(x.from, d.bucket), from: x.from, requests: x.requests, orders: x.orders,
                received_c: x.received_c, before_c: same ? prev.series[i].received_c : null,
              }));
              return (
                <div className="grid gap-6 lg:grid-cols-2">
                  <ReceivedTrend points={points} total={d.money.received_c} hasBefore={!!same} />
                  <RequestsOrders points={points} />
                </div>
              );
            })()}
          </section>

          <section className="card stack" aria-labelledby="d-funnel" data-section="funnel">
            <div className="card-head"><h2 id="d-funnel">Des demandes aux livraisons</h2><Csv href={csv("funnel")} label="parcours" /></div>
            {stats ? (
              <div className="stack-s" data-site-funnel>
                <div className="card-head"><h3 className="label">Sur le site</h3><Csv href={csv("site")} label="site" /></div>
                <Bars max={stats.visits} rows={siteSteps(stats).map((x) => ({ key: x.key, label: x.label, value: x.n, note: x.rate != null ? `${x.rate} %` : undefined }))} />
                <h3 className="label">Dans l&apos;atelier</h3>
              </div>
            ) : (
              <p className="meta" data-site-off>{site === "failed" ? "Les statistiques du site n'ont pas répondu : rechargez la page dans un moment." : "Les visites du site s'ajouteront ici quand les statistiques du site seront branchées (Réglages, Services)."}</p>
            )}
            <p className="meta">Les demandes arrivées sur la période, et jusqu&apos;où chacune est allée.</p>
            <Funnel steps={funnelSteps(d.funnel)} />
          </section>

          <section className="card stack" aria-labelledby="d-speed" data-section="speed">
            <div className="card-head"><h2 id="d-speed">Délais</h2><Csv href={csv("speed")} label="délais" /></div>
            <div className="stats">
              <Stat id="reply" label="Première réponse" value={hours(d.speed.reply_h)} note={d.speed.replied ? `${d.speed.reply_24h} sur ${d.speed.replied} en moins de 24 h` : "aucune réponse sur la période"} />
              <Stat id="to-quote" label="Demande à devis" value={days(d.speed.quote_d)} />
              <Stat id="to-delivery" label="Commande à livraison" value={days(d.speed.delivery_d)} />
            </div>
            <ReplyRing within={d.speed.reply_24h} of={d.speed.replied} />
            <h3 className="label">Commandes en retard aujourd&apos;hui{d.speed.late.length ? <span className="count">{d.speed.late.length}</span> : null}</h3>
            {d.speed.late.length ? (
              <ul className="today-list" data-late>
                {d.speed.late.map((l) => (
                  <li key={l.number}>
                    <Link className="today-row" href={`/admin/orders/${l.number}`} data-late-order={l.number}>
                      <span className="who"><strong>{l.client}</strong><span className="meta">{l.number}</span></span>
                      <span className="age late"><AlertTriangle aria-hidden="true" className="inline-icon" />prévue le {formatDay(l.due_on)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="meta" data-late-none>Aucune commande en retard.</p>}
          </section>

          <section className="card stack" aria-labelledby="d-sells" data-section="sells">
            <div className="card-head"><h2 id="d-sells">Ce qui se vend</h2><Csv href={csv("sells")} label="ce qui se vend" /></div>
            <p className="meta">Miroirs commandés sur la période (dessinés au configurateur), et combien ont été demandés.</p>
            {d.sells.items.length === 0 ? <p className="meta" data-sells-none>Aucun miroir du configurateur sur la période.</p> : (
              <div className="sells">
                {DIMS.map((dim) => {
                  const rows = d.sells.items.filter((x) => x.dim === dim);
                  if (!rows.length) return null;
                  return (
                    <div key={dim} data-dim={dim}>
                      <h3 className="label">{DIM[dim]}</h3>
                      <Bars rows={rows.slice(0, 6).map((x) => ({ key: x.key, label: valueLabel(dim, x.key), value: x.sold, note: `· ${x.asked} demandé${x.asked > 1 ? "s" : ""}` }))} />
                    </div>
                  );
                })}
              </div>
            )}
            <div className="sells">
              <div data-dim="clients">
                <h3 className="label">Particuliers et professionnels</h3>
                {d.sells.clients.length ? <Bars rows={d.sells.clients.map((x) => ({ key: x.kind, label: CLIENT_LABEL[x.kind] ?? x.kind, value: x.orders, note: formatMAD(x.c) }))} /> : <p className="meta">Aucune commande.</p>}
              </div>
              <div data-dim="cities">
                <h3 className="label">Oujda et ailleurs</h3>
                {d.sells.cities.length ? <Bars rows={d.sells.cities.map((x) => ({ key: x.city, label: CITY_LABEL[x.city] ?? x.city, value: x.orders, note: formatMAD(x.c) }))} /> : <p className="meta">Aucune commande.</p>}
              </div>
            </div>
          </section>

          <section className="card stack" aria-labelledby="d-sources" data-section="sources">
            <div className="card-head"><h2 id="d-sources">D&apos;où viennent les demandes</h2><Csv href={csv("sources")} label="sources" /></div>
            {d.sources.length ? (
              <Bars rows={d.sources.map((x) => {
                const r = rate(x.ordered, x.requests);
                return { key: x.source, label: SOURCE_LABEL[x.source] ?? x.source, value: x.requests, note: `· ${x.ordered} commande${x.ordered > 1 ? "s" : ""}${r != null ? ` (${r} %)` : ""}` };
              })} />
            ) : <p className="meta">Aucune demande sur la période.</p>}
            {stats && (
              <div className="sells" data-site-sources>
                <div>
                  <h3 className="label">Visites du site</h3>
                  {stats.sources.length ? <Bars rows={stats.sources.map((x) => ({ key: x.source, label: VISIT_SOURCE[x.source] ?? x.source, value: x.visits }))} /> : <p className="meta">Aucune visite.</p>}
                </div>
                <div>
                  <h3 className="label">Pages les plus vues</h3>
                  {stats.pages.length ? <Bars rows={stats.pages.map((x) => ({ key: x.page, label: x.page, value: x.views }))} /> : <p className="meta">Aucune page vue.</p>}
                </div>
              </div>
            )}
          </section>

          <section className="card stack" aria-labelledby="d-staff" data-section="staff">
            <div className="card-head"><h2 id="d-staff">Équipe</h2><Csv href={csv("staff")} label="équipe" /></div>
            {d.staff.length ? (
              <div className="table-wrap">
                <table className="dash-table" data-staff>
                  <thead><tr><th scope="col">Personne</th><th scope="col" className="num">Réponses</th><th scope="col" className="num">Premières réponses</th><th scope="col" className="num">Délai moyen</th></tr></thead>
                  <tbody>
                    {d.staff.map((x) => (
                      <tr key={x.id} data-staff-row={x.id}>
                        <th scope="row">{x.name}</th>
                        <td className="num">{x.replies}</td>
                        <td className="num">{x.first}</td>
                        <td className="num">{hours(x.reply_h)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="meta">Personne n&apos;a répondu à une demande sur la période.</p>}
          </section>

          <section className="card stack" aria-labelledby="d-stock" data-section="stock">
            <div className="card-head"><h2 id="d-stock">Stock et marge</h2><Csv href={csv("stock")} label="stock et marge" /></div>
            {(() => {
              const mg = margin(d.stock);
              return (
                <div className="stats">
                  <Stat id="sales" label="Ventes" value={formatMAD(d.stock.sales_c)} note={`${d.stock.orders} commande${d.stock.orders > 1 ? "s" : ""}`} />
                  <Stat id="cost" label="Coût matière" value={formatMAD(d.stock.cost_c)} note={d.stock.unpriced ? `${d.stock.unpriced} matière${d.stock.unpriced > 1 ? "s" : ""} sans prix` : undefined} />
                  <Stat id="margin" label="Marge sur matière" value={mg ? formatMAD(mg.c) : "–"} note={mg ? (mg.pct != null ? `${mg.pct} % des ventes` : undefined) : "aucune commande avec ses matières"} />
                </div>
              );
            })()}
            <h3 className="label">Sous le minimum{d.stock.low.length ? <span className="count">{d.stock.low.length}</span> : null}</h3>
            {d.stock.low.length ? (
              <ul className="po-lines" data-dash-low>
                {d.stock.low.map((l) => (
                  <li key={l.name}><span>{l.name}</span><span className="meta">{qtyLabel(Number(l.available), l.unit as Unit)} pour {qtyLabel(Number(l.min), l.unit as Unit)} minimum</span></li>
                ))}
              </ul>
            ) : <p className="meta">Tout le stock est au-dessus du minimum.</p>}
            <Link className="link" href="/admin/stock">Voir le stock</Link>
          </section>
        </div>
      )}
    </>
  );
}
