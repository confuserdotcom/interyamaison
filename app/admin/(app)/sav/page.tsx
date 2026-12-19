import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";

import { ChevronRight, LifeBuoy } from "lucide-react";
import Link from "next/link";
import { CASE_KIND, CASE_STATUS, type CaseKind, type CaseStatus, casePill, covered } from "@/lib/aftersales/labels";
import { formatDay, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { FirstRun, primaryLook } from "@/components/admin/ui";
import { formatMAD } from "@/lib/money";
import { supabaseServer } from "@/lib/supabase/server";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Service après-vente") };
}

const TABS = { open: { label: fr("À traiter"), statuses: ["open", "in_progress"] }, resolved: { label: fr("Réglés"), statuses: ["resolved"] } } as const;
type Tab = keyof typeof TABS;
const PAGE = 50;

export default async function SavPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const t = await adminT();
  await requireCan("sales.read");
  const sp = await searchParams;
  const tab: Tab = sp.tab === "resolved" ? "resolved" : "open";
  const sb = await supabaseServer();
  const [{ data: rows, error }, open, ever] = await Promise.all([
    sb.from("aftersales_cases")
      .select("id, number, kind, status, created_at, warranty_until, cost_c, orders(number, clients(name))")
      .in("status", [...TABS[tab].statuses])
      // to treat: oldest first, the longest wait on top; settled: newest first
      .order("created_at", { ascending: tab === "open" }).limit(PAGE),
    sb.from("aftersales_cases").select("id", { count: "exact", head: true }).in("status", ["open", "in_progress"]),
    sb.from("aftersales_cases").select("id", { count: "exact", head: true }),
  ]);
  // no case at all yet, in either tab: the page says what it is for (CON-314)
  const fresh = !error && !ever.error && ever.count === 0;
  const today = todayLocal();

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("Service après-vente")}</h1>
          <p className="meta">{open.count ? t.n(open.count, "{n} dossier à traiter", "{n} dossiers à traiter") : t("Aucun dossier à traiter")}</p>
        </div>
      </header>
      {fresh || (
        <nav aria-label={t("État des dossiers")}>
          <ul className="subnav tabs">
            {(Object.keys(TABS) as Tab[]).map((k) => (
              <li key={k}>
                <Link href={k === "open" ? "/admin/sav" : `/admin/sav?tab=${k}`} aria-current={k === tab ? "page" : undefined}>
                  {t(TABS[k].label)}{k === "open" && open.count ? <span className="count">{open.count}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {fresh ? (
        <FirstRun
          icon="life-buoy" help="sav" title={t("Aucun dossier SAV.")}
          line={t("Quand un client signale un problème sur une pièce livrée, ouvrez un dossier depuis la page de sa commande. Il se suit ici jusqu'à ce qu'il soit réglé.")}
          action={<Link className={primaryLook} href="/admin/orders" data-first-action>{t("Voir les commandes")}</Link>}
        />
      ) : error ? (
        <p className="alert alert-bad" role="alert">{t("La liste n'a pas pu être lue. Rechargez la page.")}</p>
      ) : !rows?.length ? (
        <p className="card empty">
          <LifeBuoy aria-hidden="true" strokeWidth={1.75} />
          <span>{tab === "open" ? t("Aucun dossier à traiter. Un dossier s'ouvre depuis la page d'une commande livrée.") : t("Aucun dossier réglé pour l'instant.")}</span>
        </p>
      ) : (
        <ul className="list inbox">
          {rows.map((r) => {
            const status = r.status as CaseStatus;
            const ok = covered(r.warranty_until, today);
            return (
              <li key={r.id} data-case={r.number} data-case-status={status}>
                <Link href={`/admin/sav/${r.number}`} className="inbox-row">
                  <span className="inbox-top">
                    <strong>{r.orders?.clients?.name ?? t("Client")}</strong>
                    <span className="age">{formatDay(r.created_at.slice(0, 10))}</span>
                  </span>
                  <span className="inbox-sub">
                    <span>{r.number}</span>
                    <span className={casePill(status)}>{t(CASE_STATUS[status])}</span>
                    <span className="meta">{t(CASE_KIND[r.kind as CaseKind])}</span>
                    <span className={ok ? "pill pill-ok" : "pill"}>{ok ? t("Sous garantie") : t("Hors garantie")}</span>
                    {r.cost_c > 0 && <span className="meta">{formatMAD(r.cost_c)}</span>}
                    {r.orders && <span className="meta">{r.orders.number}</span>}
                  </span>
                  <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
