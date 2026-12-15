import { adminT } from "@/lib/admin/lang-server";
import { ChevronLeft, Star } from "lucide-react";
import Link from "next/link";
import { formatDateTime } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { supabaseServer } from "@/lib/supabase/server";
import { ReviewActions } from "./ReviewActions";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Avis") };
}

const TABS = { new: "À lire", approved: "Gardés", hidden: "Masqués" } as const;
type Tab = keyof typeof TABS;
const PAGE = 30;

export default async function Reviews({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  const me = await requireCan("sales.read");
  const sp = await searchParams;
  const tab: Tab = sp.tab && sp.tab in TABS ? (sp.tab as Tab) : "new";
  const page = Math.max(1, Math.min(100, Number(sp.page) || 1));
  const sb = await supabaseServer();
  const [{ data, error }, fresh, stats] = await Promise.all([
    sb.from("reviews").select("id, version, stars, text, lang, author, city, publish, status, reply, created_at, orders(number), clients(id, name)")
      .eq("status", tab).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE),
    sb.from("reviews").select("id", { count: "exact", head: true }).eq("status", "new"),
    sb.from("reviews").select("stars").neq("status", "hidden"),
  ]);
  const rows = (data ?? []).slice(0, PAGE);
  const more = (data?.length ?? 0) > PAGE;
  const all = stats.data ?? [];
  const avg = all.length ? all.reduce((n, r) => n + r.stars, 0) / all.length : 0;
  const manager = can(me.role, "catalogue.write");
  const qs = (t: Tab, p?: number) => {
    const s = new URLSearchParams({ ...(t !== "new" ? { tab: t } : {}), ...(p && p > 1 ? { page: String(p) } : {}) }).toString();
    return `/admin/reviews${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <Link href="/admin/clients" className="back link-quiet"><ChevronLeft aria-hidden="true" strokeWidth={1.75} />Clients</Link>
      <header className="page-head">
        <div>
          <h1>Avis des clients</h1>
          <p className="meta" data-review-avg={all.length ? avg.toFixed(1) : ""}>
            {all.length ? `${avg.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} sur 5, ${all.length} avis` : "Aucun avis pour l'instant."}
            {" "}Le client écrit son avis sur sa page de suivi, une fois la commande livrée.
          </p>
        </div>
      </header>

      <nav aria-label="État des avis">
        <ul className="subnav tabs">
          {(Object.keys(TABS) as Tab[]).map((t) => (
            <li key={t}>
              <Link href={qs(t)} aria-current={t === tab ? "page" : undefined} data-review-tab={t}>
                {TABS[t]}{t === "new" && fresh.count ? <span className="count">{fresh.count}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {error ? (
        <p className="alert alert-bad" role="alert">La liste n&apos;a pas pu être lue. Rechargez la page.</p>
      ) : rows.length === 0 ? (
        <p className="card empty">
          <Star aria-hidden="true" strokeWidth={1.75} />
          <span>{tab === "new" ? "Aucun avis à lire." : tab === "approved" ? "Aucun avis gardé." : "Aucun avis masqué."}</span>
        </p>
      ) : (
        <ul className="review-list">
          {rows.map((r) => {
            const shown = r.status === "approved" && r.publish && !!r.text;
            return (
              <li key={r.id} className="card stack" data-review={r.orders?.number}>
                <div className="card-head">
                  <p className="review-head">
                    <span className="stars-ink" aria-label={`${r.stars} sur 5`} data-review-stars={r.stars}>{"★".repeat(r.stars)}<span className="stars-off">{"★".repeat(5 - r.stars)}</span></span>
                    <strong>{r.clients?.name ?? r.author}</strong>
                  </p>
                  <span className="meta">{formatDateTime(r.created_at)}</span>
                </div>
                {r.text
                  ? <blockquote className="review-text" lang={r.lang} dir={r.lang === "ar" ? "rtl" : undefined}>{r.text}</blockquote>
                  : <p className="meta">Des étoiles, sans texte.</p>}
                <p className="row">
                  {r.orders?.number && <Link className="link" href={`/admin/orders/${r.orders.number}`}>{r.orders.number}</Link>}
                  {shown
                    ? <span className="pill pill-ok" data-review-live>Sur le site, signé {r.author}{r.city ? `, ${r.city}` : ""}</span>
                    : r.publish ? <span className="pill pill-brass">D&apos;accord pour le site</span>
                    : <span className="pill">Pas pour le site</span>}
                </p>
                {manager ? (
                  <ReviewActions id={r.id} version={r.version} status={r.status} publish={r.publish && !!r.text} reply={r.reply} />
                ) : r.reply ? (
                  <p className="meta">Réponse de l&apos;atelier : {r.reply}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {(page > 1 || more) && (
        <nav className="pager" aria-label="Pages">
          {page > 1 && <Link className="btn btn-quiet btn-small" href={qs(tab, page - 1)}>Page précédente</Link>}
          {more && <Link className="btn btn-quiet btn-small" href={qs(tab, page + 1)}>Page suivante</Link>}
        </nav>
      )}
    </>
  );
}
