import { Package, Search } from "lucide-react";
import Link from "next/link";
import { chipLook, chipRowLook } from "@/components/admin/ui";
import { todayLocal } from "@/lib/admin/time";
import { can } from "@/lib/admin/permissions/matrix";
import { requireCan } from "@/lib/auth/session";
import {
  ATELIER_COLS, type AtelierRow, SOURCES, STAGES, type Source, type Stage, WEB_COLS, WEB_UNPAID_PAYMENTS, type WebRow,
  atelierStatuses, mergePage, sourceOf, stageOf, webSearchFilter, webStatuses,
} from "@/lib/orders/list";
import { searchFilter } from "@/lib/requests/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { TableKeys } from "../TableKeys";
import { OrderRows, plannable } from "./OrderRows";
import { OrdersBulk, type PlannableOrder } from "./OrdersBulk";

export const metadata = { title: "Commandes" };

const PAGE = 30;
type Sp = { stage?: string; tab?: string; source?: string; q?: string; page?: string };
// `tab` is the old name of `stage`: read, never written back
const href = (cur: Sp, patch: Sp) => {
  const p = new URLSearchParams(Object.entries({ ...cur, tab: undefined, page: undefined, ...patch }).filter(([, v]) => v) as [string, string][]);
  const s = p.toString();
  return `/admin/orders${s ? `?${s}` : ""}`;
};

// One list for every order (CON-42): atelier orders (from an accepted quote) and web orders
// (bought on the site), on the same stages, newest first.
export default async function Orders({ searchParams }: { searchParams: Promise<Sp> }) {
  const me = await requireCan("sales.read");
  const sp = await searchParams;
  const stage: Stage = stageOf(sp);
  // "Site" shows only web orders, "Atelier" only atelier ones (CON-82); the other table is not read
  const source: Source = sourceOf(sp.source);
  const withAtelier = source !== "site";
  const withWeb = source !== "atelier";
  // each page reads page × 30 rows from both tables, so pages stop at 30 (900 orders back)
  const page = Math.max(1, Math.min(30, Number(sp.page) || 1));
  const q = (sp.q ?? "").slice(0, 60);
  // the same search as the inbox, over order numbers and web references
  const filter = searchFilter(q);
  const webFilter = webSearchFilter(q);
  const sb = await supabaseServer();
  const upto = page * PAGE; // `range` is inclusive, so one row more than the page: that row says "next page"

  let atelier = sb.from("order_list").select(ATELIER_COLS).order("created_at", { ascending: false }).range(0, upto);
  let web = sb.from("shop_orders").select(WEB_COLS).is("orders", null).order("created_at", { ascending: false }).range(0, upto);
  if (filter && webFilter) {
    atelier = atelier.or(filter);
    web = web.or(webFilter);
  } else {
    atelier = atelier.in("status", [...atelierStatuses(stage)]);
    web = web.in("status", [...webStatuses(stage)]);
    if (stage === "unpaid") {
      atelier = atelier.gt("left_c", 0);
      web = web.in("payment_status", [...WEB_UNPAID_PAYMENTS]);
    }
  }
  const head = { count: "exact" as const, head: true };
  const webCount = () => sb.from("shop_orders").select("ref, orders(id)", head).is("orders", null);
  const none = Promise.resolve({ data: [] as AtelierRow[], error: null });
  const noWeb = Promise.resolve({ data: [] as unknown[], error: null });
  const zero = Promise.resolve({ count: 0 });
  const [a, w, openA, openW, confirmW, unpaidA, unpaidW] = await Promise.all([
    // nothing on the atelier side is ever "to confirm": skip that read
    withAtelier && (filter || atelierStatuses(stage).length) ? atelier : none,
    withWeb ? web : noWeb,
    withAtelier ? sb.from("orders").select("id", head).in("status", [...atelierStatuses("open")]) : zero,
    withWeb ? webCount().in("status", [...webStatuses("open")]) : zero,
    withWeb ? webCount().in("status", [...webStatuses("confirm")]) : zero,
    withAtelier ? sb.from("order_list").select("id", head).in("status", [...atelierStatuses("unpaid")]).gt("left_c", 0) : zero,
    withWeb ? webCount().in("status", [...webStatuses("unpaid")]).in("payment_status", [...WEB_UNPAID_PAYMENTS]) : zero,
  ]);
  const error = a.error ?? w.error;
  const { items, more } = mergePage((a.data ?? []) as AtelierRow[], (w.data ?? []) as unknown as WebRow[], page, PAGE);
  const counts: Partial<Record<Stage, number>> = {
    open: (openA.count ?? 0) + (openW.count ?? 0),
    confirm: confirmW.count ?? 0,
    unpaid: (unpaidA.count ?? 0) + (unpaidW.count ?? 0),
  };
  const now = new Date();
  // ready orders can be ticked and planned together (CON-124), by those who plan deliveries
  const ready: PlannableOrder[] = can(me.role, "deliveries.write")
    ? items.flatMap((r) => (r.kind === "atelier" && plannable(r) ? [{ id: r.row.id, number: r.number, client: r.row.client_name }] : []))
    : [];
  const meta = [
    counts.open ? `${counts.open} en cours` : "Aucune commande en cours",
    counts.confirm ? `${counts.confirm} à confirmer` : "",
    counts.unpaid ? `${counts.unpaid} à encaisser` : "",
  ].filter(Boolean).join(", ");

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Commandes</h1>
          <p className="meta">{meta}</p>
        </div>
      </header>

      <div className="filters">
        <form role="search" action="/admin/orders">
          <label className="search">
            <span className="sr-only">Chercher une commande</span>
            <Search aria-hidden="true" strokeWidth={1.75} />
            <input type="search" name="q" defaultValue={q} placeholder="Nom, téléphone, C-2026-… ou référence web" autoComplete="off" enterKeyHint="search" />
          </label>
          {!filter && stage !== "open" && <input type="hidden" name="stage" value={stage} />}
          {source !== "all" && <input type="hidden" name="source" value={source} />}
        </form>
        <nav aria-label="Origine des commandes" className={chipRowLook} data-source-chips>
          {(Object.keys(SOURCES) as Source[]).map((s) => (
            <Link key={s} className={chipLook(s === source)} href={href(sp, { source: s === "all" ? undefined : s })}
              aria-current={s === source ? "page" : undefined} data-source-chip={s}>
              {SOURCES[s].label}
            </Link>
          ))}
        </nav>
      </div>

      {filter ? (
        <p className="meta" role="status">
          {items.length ? `Résultats pour « ${q} »` : `Aucune commande pour « ${q} ».`} <Link className="link" href={href(sp, { q: undefined })}>Effacer la recherche</Link>
        </p>
      ) : (
        <nav aria-label="Étape des commandes">
          <ul className="subnav tabs">
            {(Object.keys(STAGES) as Stage[]).map((t) => (
              <li key={t}>
                <Link href={href(sp, { stage: t === "open" ? undefined : t })} aria-current={t === stage ? "page" : undefined} data-stage={t}>
                  {STAGES[t].label}{counts[t] ? <span className="count">{counts[t]}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {error ? (
        <p className="alert alert-bad" role="alert">La liste n&apos;a pas pu être lue. Rechargez la page.</p>
      ) : items.length === 0 && !filter ? (
        <p className="card empty">
          <Package aria-hidden="true" strokeWidth={1.75} />
          <span>
            {stage === "confirm" ? "Aucune commande du site à confirmer."
              : stage === "open" && source === "site" ? "Aucune commande du site en cours. Un achat sur le site arrive ici."
              : stage === "open" && source === "atelier" ? "Aucune commande de l'atelier en cours. Un devis accepté arrive ici."
              : stage === "open" ? "Aucune commande en cours. Un devis accepté ou un achat sur le site arrive ici."
              : "Aucune commande ici."}
          </span>
        </p>
      ) : items.length > 0 && (
        <>
        <OrdersBulk orders={ready} today={todayLocal(now)}>
          <OrderRows items={items} now={now} select={ready.length > 0} caption={`${source === "site" ? "Commandes du site" : source === "atelier" ? "Commandes de l'atelier" : "Commandes de l'atelier et du site"}, les plus récentes d'abord`} />
        </OrdersBulk>
        <TableKeys />
        </>
      )}
      {(page > 1 || more) && (
        <nav className="pager" aria-label="Pages">
          {page > 1 && <Link className="btn btn-quiet btn-small" href={href(sp, { page: String(page - 1) })}>Page précédente</Link>}
          {more && page < 30 && <Link className="btn btn-quiet btn-small" href={href(sp, { page: String(page + 1) })}>Page suivante</Link>}
        </nav>
      )}
    </>
  );
}
