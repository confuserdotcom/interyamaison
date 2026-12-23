import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { ChevronLeft, Star } from "lucide-react";
import Link from "next/link";
import { dayKey, formatDateTime, formatDay } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { supabaseServer } from "@/lib/supabase/server";
import { FirstRun, primaryLook } from "@/components/admin/ui";
import { reviewPhotosReady, signReviewPhotos } from "@/lib/server/privileged/reviewPhotos";
import { ReviewActions } from "./ReviewActions";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Avis") };
}

/** a delivered order still waiting to be asked for its review (review_asks) */
type Ask = { number: string; client: string; delivered_at: string; asked: boolean };

const TABS = { new: fr("À lire"), approved: fr("Gardés"), hidden: fr("Masqués") } as const;
type Tab = keyof typeof TABS;
const PAGE = 30;

export default async function Reviews({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  const t = await adminT();
  const me = await requireCan("sales.read");
  const sp = await searchParams;
  const tab: Tab = sp.tab && sp.tab in TABS ? (sp.tab as Tab) : "new";
  const page = Math.max(1, Math.min(100, Number(sp.page) || 1));
  const sb = await supabaseServer();
  // before the photo migration the page reads what it always read (ADR 0035)
  const ready = await reviewPhotosReady().catch(() => false);
  const [{ data, error }, fresh, stats, ever, asks] = await Promise.all([
    ready
      ? sb.from("reviews").select("id, version, stars, text, client_text, photo, lang, author, city, publish, status, reply, created_at, orders(number), clients(id, name)")
        .eq("status", tab).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE)
      : sb.from("reviews").select("id, version, stars, text, lang, author, city, publish, status, reply, created_at, orders(number), clients(id, name)")
        .eq("status", tab).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE)
        .then((r) => ({ ...r, data: r.data?.map((x) => ({ ...x, client_text: null as string | null, photo: null as string | null })) ?? null })),
    sb.from("reviews").select("id", { count: "exact", head: true }).eq("status", "new"),
    sb.from("reviews").select("stars").neq("status", "hidden"),
    sb.from("reviews").select("id", { count: "exact", head: true }),
    ready && tab === "new" && page === 1 ? sb.rpc("review_asks") : Promise.resolve({ data: [] as unknown }),
  ]);
  // no review at all yet, in any tab: the page says what it is for (CON-314)
  const none = !error && !ever.error && ever.count === 0;
  const rows = (data ?? []).slice(0, PAGE);
  const more = (data?.length ?? 0) > PAGE;
  // the client's photo: private until approved, so the team sees it through a short signed link
  const photos = await signReviewPhotos(rows.map((r) => r.photo));
  const waiting = (Array.isArray(asks.data) ? asks.data : []) as Ask[];
  const all = stats.data ?? [];
  const avg = all.length ? all.reduce((n, r) => n + r.stars, 0) / all.length : 0;
  const manager = can(me.role, "catalogue.write");
  const qs = (t: Tab, p?: number) => {
    const s = new URLSearchParams({ ...(t !== "new" ? { tab: t } : {}), ...(p && p > 1 ? { page: String(p) } : {}) }).toString();
    return `/admin/reviews${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <Link href="/admin/clients" className="back link-quiet"><ChevronLeft aria-hidden="true" strokeWidth={1.75} />{t("Clients")}</Link>
      <header className="page-head">
        <div>
          <h1>{t("Avis des clients")}</h1>
          <p className="meta" data-review-avg={all.length ? avg.toFixed(1) : ""}>
            {all.length ? t("{avg} sur 5, {n} avis", { avg: avg.toLocaleString("fr-FR", { maximumFractionDigits: 1 }), n: all.length }) + "." : t("Aucun avis pour l'instant.")}
            {" "}{t("Le client écrit son avis sur sa page de suivi, une fois la commande livrée.")}
          </p>
        </div>
      </header>

      {none || (
        <nav aria-label={t("État des avis")}>
          <ul className="subnav tabs">
            {(Object.keys(TABS) as Tab[]).map((k) => (
              <li key={k}>
                <Link href={qs(k)} aria-current={k === tab ? "page" : undefined} data-review-tab={k}>
                  {t(TABS[k])}{k === "new" && fresh.count ? <span className="count">{fresh.count}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {waiting.length > 0 && (
        <section className="card stack" aria-labelledby="t-asks" data-review-asks={waiting.length}>
          <h2 id="t-asks">{t("Avis à demander")}<span className="count">{waiting.length}</span></h2>
          <p className="meta">{t("Livrées sans avis, passé le délai de la demande d'avis. Aucun message ne part tout seul : ouvrez la commande, puis « Demander un avis » prépare le message WhatsApp.")}</p>
          <ul className="review-asks">
            {waiting.map((a) => (
              <li key={a.number} className="row" data-review-ask={a.number}>
                <Link className="link" href={`/admin/orders/${a.number}`}>{a.number}</Link>
                <span>{a.client}</span>
                <span className="meta">{t("livrée le {date}", { date: formatDay(dayKey(a.delivered_at)) })}</span>
                {a.asked && <span className="pill">{t("Déjà demandé")}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {none ? (
        <FirstRun
          icon="users" help="avis" title={t("Aucun avis pour l'instant.")}
          line={t("Une fois une commande livrée, demandez un avis depuis sa page : le client l'écrit sur sa page de suivi, et vous choisissez ici ce qui s'affiche sur le site.")}
          action={<Link className={primaryLook} href="/admin/orders" data-first-action>{t("Voir les commandes")}</Link>}
        />
      ) : error ? (
        <p className="alert alert-bad" role="alert">{t("La liste n'a pas pu être lue. Rechargez la page.")}</p>
      ) : rows.length === 0 ? (
        <p className="card empty">
          <Star aria-hidden="true" strokeWidth={1.75} />
          <span>{tab === "new" ? t("Aucun avis à lire.") : tab === "approved" ? t("Aucun avis gardé.") : t("Aucun avis masqué.")}</span>
        </p>
      ) : (
        <ul className="review-list">
          {rows.map((r) => {
            const shown = r.status === "approved" && r.publish && !!r.text;
            return (
              <li key={r.id} className="card stack" data-review={r.orders?.number}>
                <div className="card-head">
                  <p className="review-head">
                    <span className="stars-ink" aria-label={t("{stars} sur 5", { stars: r.stars })} data-review-stars={r.stars}>{"★".repeat(r.stars)}<span className="stars-off">{"★".repeat(5 - r.stars)}</span></span>
                    <strong>{r.clients?.name ?? r.author}</strong>
                  </p>
                  <span className="meta">{formatDateTime(r.created_at)}</span>
                </div>
                {r.text
                  ? <blockquote className="review-text" lang={r.lang} dir={r.lang === "ar" ? "rtl" : undefined}>{r.text}</blockquote>
                  : <p className="meta">{t("Des étoiles, sans texte.")}</p>}
                {r.client_text && r.client_text !== r.text && (
                  <p className="meta" data-review-client-text>{t("Corrigé par l'atelier. Le client avait écrit : {text}", { text: r.client_text })}</p>
                )}
                {r.photo && (photos.get(r.photo)
                  ? <a className="review-photo" href={photos.get(r.photo)} target="_blank" rel="noopener noreferrer" data-review-photo>
                      {/* a signed link for ten minutes: never kept, never optimised */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photos.get(r.photo)} alt={t("Photo envoyée par {author}", { author: r.author })} loading="lazy" />
                    </a>
                  : <p className="meta">{t("Une photo est jointe, mais elle n'a pas pu être lue.")}</p>)}
                <p className="row">
                  {r.orders?.number && <Link className="link" href={`/admin/orders/${r.orders.number}`}>{r.orders.number}</Link>}
                  {shown
                    ? <span className="pill pill-ok" data-review-live>{t("Sur le site, signé {author}", { author: r.city ? `${r.author}, ${r.city}` : r.author })}</span>
                    : r.publish ? <span className="pill pill-brass">{t("D'accord pour le site")}</span>
                    : <span className="pill">{t("Pas pour le site")}</span>}
                </p>
                {manager ? (
                  <ReviewActions id={r.id} version={r.version} status={r.status} publish={r.publish && !!r.text} reply={r.reply} text={ready ? r.text : null} />
                ) : r.reply ? (
                  <p className="meta">{t("Réponse de l'atelier : {reply}", { reply: r.reply })}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {(page > 1 || more) && (
        <nav className="pager" aria-label={t("Pages")}>
          {page > 1 && <Link className="btn btn-quiet btn-small" href={qs(tab, page - 1)}>{t("Page précédente")}</Link>}
          {more && <Link className="btn btn-quiet btn-small" href={qs(tab, page + 1)}>{t("Page suivante")}</Link>}
        </nav>
      )}
    </>
  );
}
