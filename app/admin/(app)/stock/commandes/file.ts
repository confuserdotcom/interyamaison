import "server-only";
import { todayLocal } from "@/lib/admin/time";
import { getBusiness } from "@/lib/businessFacts";
import { purchasePdf } from "@/lib/pdf/purchase";
import type { Unit } from "@/lib/stock/bom";
import { supabaseServer } from "@/lib/supabase/server";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

/** the purchase order as its PDF, with the manager's rights (line prices); null when it can't be read */
export async function purchaseFile(sb: Sb, number: string): Promise<Buffer | null> {
  const { data: p } = await sb.from("purchase_list").select("id, number, sent_at, expected_on, note, supplier_name, supplier_phone, supplier_email").eq("number", number).maybeSingle();
  if (!p?.id) return null;
  const [{ data: lines }, { data: costs, error }, b] = await Promise.all([
    sb.from("purchase_line_list").select("id, material_name, qty, unit").eq("purchase_id", p.id).order("position"),
    sb.rpc("purchase_costs", { p_id: p.id }),
    getBusiness(),
  ]);
  if (error) return null;
  const cost = new Map((costs ?? []).map((c) => [c.id, c.unit_cost_c]));
  return purchasePdf({
    number: p.number!,
    issuedOn: p.sent_at ? todayLocal(new Date(p.sent_at)) : todayLocal(),
    expectedOn: p.expected_on, note: p.note,
    supplier: { name: p.supplier_name!, phone: p.supplier_phone, email: p.supplier_email },
    lines: (lines ?? []).map((l) => ({ name: l.material_name!, qty: Number(l.qty), unit: l.unit as Unit, unit_cost_c: cost.get(l.id!) ?? null })),
    atelier: { name: b.name, street: b.street ?? "", city: b.city, phones: b.phones, email: b.email },
  });
}
