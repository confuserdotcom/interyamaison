import { Boxes, Plus, Search } from "lucide-react";
import Link from "next/link";
import { afterFilter, decodeCursor, pageOf } from "@/lib/admin/paging/cursor";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { KIND_LABEL, MATERIAL_KINDS, type MaterialKind, type Unit, isKind, qtyLabel } from "@/lib/stock/bom";
import { variantLabel } from "@/lib/stock/form";
import { supabaseServer } from "@/lib/supabase/server";
import { MoveForm } from "./MoveForm";
import { StockNav } from "./StockNav";

export const metadata = { title: "Stock" };

const PAGE = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLS = "id, name, kind, variant, unit, min_qty, on_hand, reserved, available, low, active, version, supplier_name, supplier_id";

type Row = {
  id: string; name: string; kind: MaterialKind; variant: string | null; unit: Unit; min_qty: number; on_hand: number;
  reserved: number; available: number; low: boolean; active: boolean; version: number; supplier_name: string | null; supplier_id: string | null;
};

/** every material: what is free, what orders hold, what is under its minimum (first) */
export default async function Stock({ searchParams }: { searchParams: Promise<{ type?: string; q?: string; archives?: string; after?: string; vu?: string }> }) {
  const me = await requireCan("stock.read");
  const { type = "", q = "", archives = "", after, vu = "" } = await searchParams;
  const sb = await supabaseServer();
  const term = q.trim().slice(0, 60).replace(/[%_,()]/g, " ");
  const cur = decodeCursor(after);
  // D6: what is under its minimum first (never more than a page), then the rest by name, 50 at a time
  const base = (low: boolean, count = false) => {
    let query = sb.from("material_list").select(COLS, count ? { count: "exact" } : undefined).eq("active", archives !== "1").eq("low", low);
    if (isKind(type)) query = query.eq("kind", type);
    if (term) query = query.ilike("name", `%${term}%`);
    return query;
  };
  let rest = base(false, true);
  if (cur) rest = rest.or(afterFilter("name", cur, "asc"));
  const [lowQ, restQ] = await Promise.all([
    cur ? Promise.resolve({ data: [], error: null, count: null }) : base(true, true).order("kind").order("name").limit(PAGE),
    rest.order("name").order("id").limit(PAGE + 1),
  ]);
  const error = lowQ.error ?? restQ.error;
  const page = pageOf((restQ.data ?? []) as Row[], PAGE, (r) => ({ v: r.name, id: r.id }));
  const lowRows = (lowQ.data ?? []) as Row[];
  const shown = [...lowRows, ...page.rows];
  // the material someone just received, corrected or counted stays in view, even if it left the low group
  const moved = UUID.test(vu) && !shown.some((r) => r.id === vu)
    ? ((await sb.from("material_list").select(COLS).eq("id", vu).maybeSingle()).data as Row | null)
    : null;
  const rows = moved ? [moved, ...shown] : shown;
  const low = lowQ.count ?? 0;
  const total = low + (restQ.count ?? 0);
  const href = (t: string) => `/admin/stock?${new URLSearchParams({ ...(t ? { type: t } : {}), ...(term ? { q: term } : {}) })}`.replace(/\?$/, "");
  const more = (n: string) => `/admin/stock?${new URLSearchParams({ ...(isKind(type) ? { type } : {}), ...(term ? { q: term } : {}), ...(archives === "1" ? { archives } : {}), after: n })}`;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Stock</h1>
          <p className="meta" data-stock-summary>
            {total ? `${total} matériau${total > 1 ? "x" : ""}${low ? `, ${low} sous le minimum` : ""}` : cur ? "Fin de la liste" : "Aucun matériau"}
          </p>
        </div>
        {can(me.role, "purchasing.write") && <Link className="btn btn-small" href="/admin/stock/new" data-material-new><Plus aria-hidden="true" strokeWidth={1.75} />Ajouter un matériau</Link>}
      </header>
      <StockNav here="materials" />

      <form className="filters" role="search" action="/admin/stock">
        <label className="search">
          <span className="sr-only">Chercher un matériau</span>
          <Search aria-hidden="true" />
          <input type="search" name="q" defaultValue={term} placeholder="Chercher un matériau" data-stock-search />
        </label>
        {isKind(type) && <input type="hidden" name="type" value={type} />}
      </form>
      <nav aria-label="Type">
        <ul className="row chips">
          <li><Link className="chip" href={href("")} aria-current={!isKind(type) ? "page" : undefined}>Tout</Link></li>
          {MATERIAL_KINDS.map((k) => (
            <li key={k}><Link className="chip" href={href(k)} aria-current={type === k ? "page" : undefined}>{KIND_LABEL[k]}</Link></li>
          ))}
        </ul>
      </nav>

      {error ? (
        <p className="alert alert-bad" role="alert">Le stock n&apos;a pas pu être lu. Rechargez la page.</p>
      ) : rows.length === 0 ? (
        <p className="card empty">
          <Boxes aria-hidden="true" strokeWidth={1.75} />
          <span>
            {term || isKind(type) ? "Aucun matériau ne correspond." : can(me.role, "purchasing.write")
              ? "Ajoutez vos matériaux (verre, profilés, LED…) : chaque commande réservera ce qu'elle utilise."
              : "Le gérant n'a pas encore ajouté de matériaux."}
          </span>
        </p>
      ) : (
        <ul className="list stock" data-stock-list>
          {rows.map((r) => (
            <li key={r.id} data-material={r.id} data-low={r.low ? "1" : undefined}>
              <div className="list-main">
                <Link className="who" href={`/admin/stock/${r.id}`}>
                  <strong>{r.name}</strong>
                  <span className="meta">
                    {KIND_LABEL[r.kind]}{r.variant ? `, ${variantLabel(r.kind, r.variant)}` : ""}{r.supplier_name ? `, ${r.supplier_name}` : ""}
                  </span>
                </Link>
                <span className="stock-nums">
                  <strong data-available>{qtyLabel(Number(r.available), r.unit)}</strong>
                  <span className="meta">
                    libre{Number(r.reserved) > 0 ? `, ${qtyLabel(Number(r.reserved), r.unit)} réservé` : ""}
                    {Number(r.min_qty) > 0 ? `, minimum ${qtyLabel(Number(r.min_qty), r.unit)}` : ""}
                  </span>
                  {r.low && <span className="pill pill-bad" data-low-pill>Sous le minimum</span>}
                  {r.low && can(me.role, "purchasing.write") && r.supplier_id && (
                    <Link className="link" href={`/admin/stock/commandes/new?fournisseur=${r.supplier_id}`} data-order-low>Commander</Link>
                  )}
                </span>
              </div>
              {r.active && <MoveForm id={r.id} version={r.version} unit={r.unit} name={r.name} />}
            </li>
          ))}
        </ul>
      )}
      {(cur || page.next) && (
        <p className="row">
          {cur && <Link className="btn btn-small" href={href(isKind(type) ? type : "")}>Début de la liste</Link>}
          {page.next && <Link className="btn btn-small" href={more(page.next)} data-stock-next>Suivants</Link>}
        </p>
      )}
      <p className="meta">
        {archives === "1" ? <Link className="link" href="/admin/stock">Voir les matériaux en usage</Link> : <Link className="link" href="/admin/stock?archives=1">Voir les matériaux archivés</Link>}
      </p>
    </>
  );
}
