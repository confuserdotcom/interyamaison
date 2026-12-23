import { redirect } from "next/navigation";
import { adminLang, adminT } from "@/lib/admin/lang-server";
import { readAll } from "@/lib/admin/paging/readAll";
import { can } from "@/lib/admin/permissions/matrix";
import { countTabs, savedTabs } from "@/lib/admin/views/tabs";
import { parseView } from "@/lib/admin/views/query";
import { requireCan } from "@/lib/auth/session";
import { SUPPLIER_STATES,
  buildSuppliers, groupSuppliers, legacySuppliersQuery, type PurchaseLineRow, type PurchaseRow, selectSuppliers, type SuppliedMaterial, suppliersView,
} from "@/lib/stock/suppliersView";
import { supabaseServer } from "@/lib/supabase/server";
import { StockNav } from "../StockNav";
import { SuppliersView } from "./SuppliersView";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Fournisseurs") };
}

/**
 * Suppliers as a view (CON-175, ADR 0007): by what they supply, by name or by last purchase, active
 * ones first. Both facts come from the materials and the purchase orders (lib/stock/suppliersView.ts).
 * Adding and editing happen in a sheet (CON-75).
 */
export default async function Suppliers({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const me = await requireCan("purchasing.read");
  const sp = await searchParams;
  // links from before the view (`?tab=`) still open the same list
  const legacy = legacySuppliersQuery(sp);
  if (legacy !== null) redirect(`/admin/stock/suppliers${legacy ? `?${legacy}` : ""}`);

  const params = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])));
  const query = parseView(suppliersView, params);
  const lang = await adminLang(params.get("lang"));

  const sb = await supabaseServer();
  // this page's saved views, as tabs; RLS leaves out what this person may not see (CON-90)
  const views = await sb.from("admin_views").select("id, name, query").eq("page", "suppliers").order("position").order("created_at").limit(50);
  const [suppliers, materials, purchases, lines] = await Promise.all([
    readAll((a, b) => sb.from("suppliers").select("id, version, name, phone, email, lead_days, note, active").order("name").order("id").range(a, b), (r) => r.id),
    readAll((a, b) => sb.from("materials").select("id, kind, supplier_id").eq("active", true).not("supplier_id", "is", null).order("id").range(a, b), (r) => r.id),
    readAll((a, b) => sb.from("purchase_orders").select("id, supplier_id, status, sent_at, created_at").neq("status", "draft").order("created_at", { ascending: false }).order("id").range(a, b), (r) => r.id),
    readAll((a, b) => sb.from("purchase_line_list").select("id, purchase_id, kind, received_qty").order("id").range(a, b), (r) => r.id!),
  ]);
  const reads = [suppliers, materials, purchases, lines];
  const all = buildSuppliers(suppliers.rows, materials.rows as SuppliedMaterial[], purchases.rows as PurchaseRow[], lines.rows as PurchaseLineRow[]);
  const items = selectSuppliers(all, query);

  return (
    <SuppliersView
      query={query}
      counts={countTabs(query, "state", SUPPLIER_STATES, (q) => selectSuppliers(all, q).length)}
      saved={savedTabs(views.data ?? [], suppliersView, "/admin/stock/suppliers", params, (q) => selectSuppliers(all, q).length)}
      items={items}
      sections={groupSuppliers(items, query.group)}
      any={all.length > 0}
      capped={reads.some((r) => r.capped)}
      failed={reads.some((r) => r.failed)}
      writer={can(me.role, "purchasing.write")}
      tabs={<StockNav here="suppliers" role={me.role} />}
      lang={lang}
    />
  );
}
