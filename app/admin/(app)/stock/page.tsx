import { redirect } from "next/navigation";
import { adminLang, adminT } from "@/lib/admin/lang-server";
import { readAll } from "@/lib/admin/paging/readAll";
import { can } from "@/lib/admin/permissions/matrix";
import { countTabs, savedTabs } from "@/lib/admin/views/tabs";
import { parseView } from "@/lib/admin/views/query";
import { requireCan } from "@/lib/auth/session";
import { LEVELS, groupMaterials, legacyStockQuery, type MaterialRow, selectMaterials, stockView, supplierOptions, toMaterial } from "@/lib/stock/view";
import { supabaseServer } from "@/lib/supabase/server";
import { TableKeys } from "../TableKeys";
import { StockNav } from "./StockNav";
import { StockView } from "./StockView";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Stock") };
}

const COLS = "id, name, kind, variant, unit, min_qty, reserved, available, low, active, version, supplier_id, supplier_name";

/**
 * Every material as a view (CON-175, ADR 0007): what is under its minimum comes first with its Order
 * button (CON-75), then the rest; or by kind, or by supplier. Filters, search, sort and grouping
 * live in the address. The whole stock is read, so the counts are right.
 */
export default async function Stock({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const me = await requireCan("stock.read");
  const sp = await searchParams;
  // the material someone just received, corrected or counted (MoveForm) stays in view
  const vu = typeof sp.vu === "string" ? sp.vu : undefined;
  // links from before the view (`?tab=`, `?type=`, `?archives=`) still open the same list
  const legacy = legacyStockQuery(sp);
  if (legacy !== null) {
    const to = new URLSearchParams(legacy);
    if (vu) to.set("vu", vu);
    redirect(`/admin/stock${to.size ? `?${to}` : ""}`);
  }

  const params = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])));
  const query = parseView(stockView, params);
  const lang = await adminLang(params.get("lang"));

  const sb = await supabaseServer();
  // this page's saved views, as tabs; RLS leaves out what this person may not see (CON-90)
  const views = await sb.from("admin_views").select("id, name, query").eq("page", "stock").order("position").order("created_at").limit(50);
  const { rows, capped, failed } = await readAll((from, to) => sb.from("material_list").select(COLS).order("name").order("id").range(from, to), (r) => r.id!);
  const all = (rows as MaterialRow[]).map(toMaterial);
  const items = selectMaterials(all, query, vu);

  return (
    <>
      <TableKeys />
      <StockView
        query={query}
        counts={countTabs(query, "level", LEVELS, (q) => selectMaterials(all, q).length)}
        saved={savedTabs(views.data ?? [], stockView, "/admin/stock", params, (q) => selectMaterials(all, q).length)}
        items={items}
        keep={vu}
        sections={groupMaterials(items, query.group)}
        suppliers={supplierOptions(all)}
        low={all.filter((m) => m.level === "low").length}
        archived={all.filter((m) => m.level === "archived").length}
        any={all.some((m) => m.level !== "archived")}
        capped={capped}
        failed={failed}
        buyer={can(me.role, "purchasing.write")}
        receives={me.role !== "artisan"}
        tabs={<StockNav here="materials" role={me.role} />}
        lang={lang}
      />
    </>
  );
}
