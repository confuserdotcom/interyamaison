import { Bot } from "lucide-react";
import { type Figures, type Settings, CACHE_FLOOR, CENT, alertLines, alertsOf, dollars, hitRate, inMad, percent } from "@/lib/assistant/figures";
import { adminT } from "@/lib/admin/lang-server";
import { can } from "@/lib/admin/permissions/matrix";
import { formatDateTime } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { bucketLabel } from "@/lib/dashboard/period";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert } from "../../../Alert";
import { Panel, Stat } from "../../dashboard/Charts";
import { CapsForm } from "./CapsForm";
import { SpendChart } from "./SpendChart";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Assistant") };
}

/** what the assistant costs, for the owner and the manager; the owner also sets the caps (CON-341) */
export default async function AssistantCost() {
  const t = await adminT();
  const me = await requireCan("automations");
  const sb = await supabaseServer();
  const [figures, settings] = await Promise.all([
    sb.rpc("assistant_figures"),
    sb.from("assistant_settings").select("*").eq("id", 1).single(),
  ]);
  if (figures.error || settings.error) {
    console.error("[settings] assistant costs:", (figures.error ?? settings.error)!.message);
    return <Alert kind="bad">{t("Les coûts de l'assistant ne s'affichent pas pour le moment. Réessayez plus tard.")}</Alert>;
  }
  const f = figures.data as unknown as Figures;
  const s = settings.data;
  const { data: who } = s.updated_by ? await sb.from("profiles").select("full_name").eq("id", s.updated_by).maybeSingle() : { data: null };
  const last = s.updated_by ? t("Dernière modification le {date} par {who}.", { date: formatDateTime(s.updated_at), who: who?.full_name ?? t("un ancien membre") }) : null;
  const used = f.month.calls > 0 || f.days.some((d) => d.cost > 0);
  return (
    <div className="flex flex-col gap-4" data-assistant-cost>
      {alertLines(alertsOf(f, s), t).map((a) => <Alert key={a.kind} kind="warn" className="max-w-none"><span data-cost-alert={a.kind}>{a.text}</span></Alert>)}
      {used ? <Costs f={f} s={s} /> : (
        <div className="card empty" data-cost-empty>
          <Bot aria-hidden="true" strokeWidth={1.75} />
          <p>{t("Personne n'a utilisé l'assistant ces 30 derniers jours. Ce qu'il coûte s'affichera ici dès la première question.")}</p>
        </div>
      )}
      <CapsForm initial={s} version={s.version} last={last} owner={can(me.role, "company.manage")} />
    </div>
  );
}

async function Costs({ f, s }: { f: Figures; s: Settings }) {
  const t = await adminT();
  const both = (micro: number) => `${inMad(micro, s.mad_per_usd_c)} (${dollars(micro, t.lang)})`;
  const rate = hitRate(f.cache);
  const people = f.people.filter((p) => p.month > 0);
  const top = Math.max(0, ...people.map((p) => p.month));
  return (
    <>
      <Panel id="assistant-spend" title={t("Dépenses")}>
        <div className="stats">
          <Stat id="today" label={t("Aujourd'hui")} value={inMad(f.today.cost, s.mad_per_usd_c)}
            note={t("{spent} sur {cap} au plus", { spent: dollars(f.today.cost, t.lang), cap: dollars(s.company_day_cents * CENT, t.lang) })} />
          <Stat id="month" label={t("Ce mois-ci")} value={inMad(f.month.cost, s.mad_per_usd_c)}
            note={t("{spent} sur un budget de {budget}", { spent: dollars(f.month.cost, t.lang), budget: dollars(s.month_cents * CENT, t.lang) })} />
          {f.tasks.median !== null && f.tasks.p90 !== null && (
            <Stat id="task" label={t("Une tâche, d'habitude")} value={inMad(f.tasks.median, s.mad_per_usd_c)}
              note={t("1 sur 10 coûte {cost} ou plus", { cost: both(f.tasks.p90) })} />
          )}
          {rate !== null && (
            <Stat id="cache" label={t("Relu à prix réduit")} value={`${percent(rate)} %`}
              note={t("{pct} % ou plus, c'est bien", { pct: percent(CACHE_FLOOR) })} />
          )}
        </div>
        <p className="meta">{t("Une tâche est une conversation. Les tâches et la relecture portent sur les 30 derniers jours.")}</p>
      </Panel>

      <section className="card" data-section="assistant-days">
        <SpendChart days={f.days.map((d) => ({ label: bucketLabel(d.day, "day", t.lang), usd: d.cost / 1_000_000, mad: inMad(d.cost, s.mad_per_usd_c), dollars: dollars(d.cost, t.lang) }))}
          total={both(f.days.reduce((sum, d) => sum + d.cost, 0))} />
      </section>

      {people.length > 0 && (
        <Panel id="assistant-people" title={t("Par personne, ce mois-ci")}>
          <ul className="hbars">
            {people.map((p) => (
              <li key={p.id ?? "gone"} data-person-cost={p.id ?? "gone"}>
                <span className="hbar-label">
                  {p.name ?? t("Anciens membres")}
                  {p.today > 0 && <span className="meta"> {t("dont {cost} aujourd'hui", { cost: inMad(p.today, s.mad_per_usd_c) })}</span>}
                </span>
                <span className="hbar-track" aria-hidden="true"><span className="hbar" style={{ width: top ? `${(p.month / top) * 100}%` : 0 }} /></span>
                <strong className="num">{both(p.month)}</strong>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
