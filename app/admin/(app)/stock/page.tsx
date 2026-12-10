import { ShoppingCart } from "lucide-react";
import Link from "next/link";
import { DataList, type ListTab } from "@/components/admin/ui";
import { afterFilter, decodeCursor, pageOf } from "@/lib/admin/paging/cursor";
import { listHref } from "@/lib/admin/ui/listQuery";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { KIND_LABEL, MATERIAL_KINDS, type MaterialKind, type Unit, isKind, qtyLabel } from "@/lib/stock/bom";
import { variantLabel } from "@/lib/stock/form";
import { supabaseServer } from "@/lib/supabase/server";
import { MoveForm } from "./MoveForm";
import { StockNav } from "./StockNav";
import { primary } from "./ui";

export const metadata = { title: "Stock" };

const PAGE = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLS = "id, name, kind, variant, unit, min_qty, on_hand, reserved, available, low, active, version, supplier_name, supplier_id";
const TABS = ["all", "low", "archived"] as const;
type Tab = (typeof TABS)[number];

type Row = {
  id: string; name: string; kind: MaterialKind; variant: string | null; unit: Unit; min_qty: number; on_hand: number;
  reserved: number; available: number; low: boolean; active: boolean; version: number; supplier_name: string | null; supplier_id: string | null;
};
type Search = { tab?: string; type?: string; q?: string; archives?: string; after?: string; vu?: string };

/**
 * Every material: what is free, what orders hold, and what is under its minimum, which comes
 * first with its Order button (CON-75). Search, type and tab live in the address; 50 a page.
 */
export default async function Stock({ searchParams }: { searchParams: Promise<Search> }) {
  const me = await requireCan("stock.read");
  const sp = await searchParams;
  // ?archives=1 is the address the old page used; it still opens the archive
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : sp.archives === "1" ? "archived" : "all";
  const type = isKind(sp.type ?? "") ? (sp.type as MaterialKind) : "";
  const term = (sp.q ?? "").trim().slice(0, 60).replace(/[%_,()]/g, " ").trim();
  const cur = decodeCursor(sp.after);
  const buyer = can(me.role, "purchasing.write");
  const sb = await supabaseServer();

  const base = (opts: { low?: boolean; active: boolean; count?: boolean }) => {
    let query = sb.from("material_list").select(COLS, opts.count ? { count: "exact" } : undefined).eq("active", opts.active);
    if (opts.low !== undefined) query = query.eq("low", opts.low);
    if (type) query = query.eq("kind", type);
    if (term) query = query.ilike("name", `%${term}%`);
    return query;
  };
  // the page's own list: under "all" the low group heads page one, then the rest by name
  let rest = tab === "archived" ? base({ active: false, count: true }) : base({ active: true, low: tab === "low", count: true });
  if (cur) rest = rest.or(afterFilter("name", cur, "asc"));
  const [lowQ, restQ, lowCount] = await Promise.all([
    tab === "all" && !cur ? base({ active: true, low: true }).order("kind").order("name").limit(PAGE) : Promise.resolve({ data: [], error: null }),
    rest.order("name").order("id").limit(PAGE + 1),
    // the tab's badge: under the minimum, with no search or type filter
    sb.from("material_list").select("id", { count: "exact", head: true }).eq("active", true).eq("low", true),
  ]);
  const error = lowQ.error ?? restQ.error;
  const page = pageOf((restQ.data ?? []) as Row[], PAGE, (r) => ({ v: r.name, id: r.id }));
  const shown = [...((lowQ.data ?? []) as Row[]), ...page.rows];
  // the material someone just received, corrected or counted stays in view, even if it left the low group
  const moved = UUID.test(sp.vu ?? "") && !shown.some((r) => r.id === sp.vu)
    ? ((await sb.from("material_list").select(COLS).eq("id", sp.vu!).maybeSingle()).data as Row | null)
    : null;
  const rows = moved ? [moved, ...shown] : shown;
  const low = lowCount.count ?? 0;

  const query = { q: term, tab, filters: (type ? { type } : {}) as Record<string, string> };
  const tabs: ListTab<Tab>[] = [
    { key: "all", label: "En usage" },
    { key: "low", label: "Sous le minimum", count: low },
    { key: "archived", label: "Archivés" },
  ];
  const href = (change: Parameters<typeof listHref>[3]) => listHref("/admin/stock", query, TABS, change);
  const next = page.next ? `${href({})}${href({}).includes("?") ? "&" : "?"}after=${encodeURIComponent(page.next)}` : null;
  const lowShown = rows.filter((r) => r.low && r.active).length;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3 pb-4 sm:pb-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Stock</h1>
          <p className="text-sm text-[var(--color-text-secondary)]" data-stock-summary>
            {low ? `${low} matériau${low > 1 ? "x" : ""} sous le minimum` : "Rien sous le minimum"}
          </p>
        </div>
        {buyer && <Link className={primary} href="/admin/stock/new" data-material-new>Ajouter un matériau</Link>}
      </header>
      <StockNav here="materials" />

      {error && <p className="alert alert-bad mb-3" role="alert">Le stock n&apos;a pas pu être lu. Rechargez la page.</p>}

      <DataList
        path="/admin/stock"
        query={query}
        tabs={tabs}
        searchLabel="Chercher un matériau"
        filters={<Kinds type={type} href={href} />}
        empty={
          tab === "low" ? { title: "Rien sous le minimum.", description: "Les matériaux qui passent sous leur minimum s'affichent ici, avec un bouton pour les commander." }
          : tab === "archived" ? { title: "Aucun matériau archivé." }
          : type ? { title: `Aucun matériau de type ${KIND_LABEL[type].toLowerCase()}.` }
          : buyer ? { title: "Aucun matériau.", description: "Ajoutez vos matériaux (verre, profilés, LED…) : chaque commande réservera ce qu'elle utilise.", action: <Link className={primary} href="/admin/stock/new">Ajouter un matériau</Link> }
          : { title: "Aucun matériau.", description: "Le gérant n'a pas encore ajouté de matériaux." }
        }
      >
        {rows.map((r, i) => (
          <MaterialRow key={r.id} r={r} buyer={buyer}
            head={tab === "all" && !cur && lowShown > 0 ? (i === 0 && r.low ? "À commander" : i === lowShown && !moved ? "Le reste" : undefined) : undefined} />
        ))}
      </DataList>

      {(cur || next) && (
        <nav className="flex gap-2 pt-4" aria-label="Pages">
          {cur && <Link className="btn btn-quiet btn-small" href={href({})}>Début de la liste</Link>}
          {next && <Link className="btn btn-quiet btn-small" href={next} data-stock-next>Suivants</Link>}
        </nav>
      )}
    </>
  );
}

/** type chips: Tout plus one per kind of material */
function Kinds({ type, href }: { type: string; href: (c: { filters: Record<string, string | null> }) => string }) {
  const chip = "inline-flex min-h-11 shrink-0 items-center rounded-full border px-3 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 md:min-h-9";
  const on = "border-[var(--color-border-emphasized)] bg-[var(--color-background-muted)] font-semibold";
  const off = "border-[var(--color-border)] hover:bg-[var(--color-overlay-hover)]";
  // phone: one row that scrolls sideways, so ten chips do not push the list below the fold
  return (
    <nav aria-label="Type" className="flex w-full gap-2 max-md:overflow-x-auto max-md:[scrollbar-width:none] md:flex-wrap" data-kind-chips>
      <Link className={`${chip} ${!type ? on : off}`} href={href({ filters: { type: null } })} aria-current={!type ? "page" : undefined}>Tout</Link>
      {MATERIAL_KINDS.map((k) => (
        <Link key={k} className={`${chip} ${type === k ? on : off}`} href={href({ filters: { type: k } })} aria-current={type === k ? "page" : undefined}>{KIND_LABEL[k]}</Link>
      ))}
    </nav>
  );
}

function MaterialRow({ r, buyer, head }: { r: Row; buyer: boolean; head?: string }) {
  const lowNow = r.low && r.active;
  return (
    <div className="flex flex-col" data-material={r.id} data-low={lowNow ? "1" : undefined}>
      {head && <h2 className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wide text-[var(--color-text-secondary)] uppercase" data-stock-group>{head}</h2>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3">
        <Link href={`/admin/stock/${r.id}`} className="dt-main flex min-h-11 min-w-0 flex-1 basis-56 flex-col justify-center rounded-lg hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
          <span className="flex items-center gap-2">
            {lowNow && <span className="size-2 shrink-0 rounded-full bg-[var(--color-icon-error)]" aria-hidden="true" />}
            <strong className="truncate font-semibold">{r.name}</strong>
          </span>
          <span className="truncate text-sm text-[var(--color-text-secondary)]">
            {KIND_LABEL[r.kind]}{r.variant ? `, ${variantLabel(r.kind, r.variant)}` : ""}{r.supplier_name ? `, ${r.supplier_name}` : ""}
          </span>
        </Link>
        <span className="flex min-w-32 flex-col text-end tabular-nums max-sm:flex-1 max-sm:text-start">
          <strong className={lowNow ? "text-[var(--color-text-error)]" : undefined} data-available>{qtyLabel(Number(r.available), r.unit)}</strong>
          <span className="text-sm text-[var(--color-text-secondary)]">
            libre{Number(r.reserved) > 0 ? `, ${qtyLabel(Number(r.reserved), r.unit)} réservé` : ""}
            {Number(r.min_qty) > 0 ? `, min. ${qtyLabel(Number(r.min_qty), r.unit)}` : ""}
          </span>
          {lowNow && <span className="sr-only" data-low-pill>Sous le minimum</span>}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {lowNow && buyer && (
            <Link className={primary} href={r.supplier_id ? `/admin/stock/commandes/new?fournisseur=${r.supplier_id}` : "/admin/stock/commandes/new"}
              aria-label={`Commander : ${r.name}`} data-order-low>
              <ShoppingCart aria-hidden="true" size={16} strokeWidth={1.75} />Commander
            </Link>
          )}
          {r.active && <MoveForm id={r.id} version={r.version} unit={r.unit} name={r.name} />}
        </span>
      </div>
    </div>
  );
}
