import "server-only";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import type { MaterialOpt } from "./PurchaseForm";

/** what the purchase form picks from: active suppliers, and active materials with their last price (manager) */
export async function formOptions() {
  await requireCan("purchasing.write");
  const sb = await supabaseServer();
  const [{ data: suppliers }, { data: mats }, { data: costs }] = await Promise.all([
    sb.from("suppliers").select("id, name").eq("active", true).order("name"),
    sb.from("material_list").select("id, name, unit, supplier_id, available, min_qty, low").eq("active", true).order("name"),
    sb.rpc("material_costs"),
  ]);
  const cost = new Map((costs ?? []).map((c) => [c.id, c.cost_c]));
  const materials: (MaterialOpt & { available: number; min_qty: number; low: boolean })[] = (mats ?? []).map((m) => {
    const c = cost.get(m.id!) ?? 0;
    return {
      id: m.id!, name: m.name!, unit: m.unit as MaterialOpt["unit"], supplier_id: m.supplier_id,
      cost: c ? (c / 100).toFixed(2).replace(".", ",").replace(/,00$/, "") : "",
      available: Number(m.available), min_qty: Number(m.min_qty), low: !!m.low,
    };
  });
  return { suppliers: suppliers ?? [], materials };
}
