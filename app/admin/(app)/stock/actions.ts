"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCan } from "@/lib/auth/session";
import { parseMAD } from "@/lib/money";
import { parseQty } from "@/lib/stock/bom";
import { type MaterialErrors, parseMaterial, stockRefusal } from "@/lib/stock/form";
import { reserveOrder } from "@/lib/stock/reserve";
import { supabaseServer } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORDER = /^C-\d{4}-\d{4,}$/;

function refresh(order?: string) {
  revalidatePath("/admin/stock", "layout");
  revalidatePath("/admin");
  if (order) revalidatePath(`/admin/orders/${order}`);
}

/** what was typed, sent back on a refusal so the form keeps it (React resets a form after its action) */
export type MaterialTyped = Record<"name" | "kind" | "variant" | "unit" | "cost" | "min" | "on_hand" | "supplier" | "note", string> & { active: boolean };
export type MaterialState = { seq: number; error?: string; errors?: MaterialErrors; values?: MaterialTyped };

const typed = (f: FormData): MaterialTyped => {
  const s = (k: string) => String(f.get(k) ?? "");
  return {
    name: s("name"), kind: s("kind"), variant: s("variant"), unit: s("unit"), cost: s("cost"), min: s("min"),
    on_hand: s("on_hand"), supplier: s("supplier"), note: s("note"), active: f.get("active") === "on",
  };
};

/** add a material (with what is on the shelf) or change one: manager only */
export async function saveMaterial(prev: MaterialState, f: FormData): Promise<MaterialState> {
  await requireCan("purchasing.write");
  const seq = prev.seq + 1;
  const id = String(f.get("id") ?? "");
  if (id && !UUID.test(id)) return { seq, error: stockRefusal({ message: "not_found" }) };
  const r = parseMaterial((k) => f.get(k), !id);
  if ("errors" in r) return { seq, errors: r.errors, error: fr("Vérifiez les champs en rouge."), values: typed(f) };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("save_material", { p_id: (id || null) as string, p_version: Number(f.get("version") ?? 0), p: r.p as never });
  if (error || !data) return { seq, error: stockRefusal(error), values: typed(f) };
  refresh();
  redirect(`/admin/stock/${data}?ok=${id ? "modifie" : "ajoute"}`);
}

/** receive, correct or count: the whole team, from the phone */
export async function moveStock(id: string, version: number, kind: string, qty: string, cost: string, reason: string): Promise<{ error?: string; ok?: string }> {
  await requireCan("stock.move");
  if (!UUID.test(id) || !Number.isInteger(version) || !["receive", "adjust", "count"].includes(kind)) return { error: stockRefusal({ message: "not_found" }) };
  const q = parseQty(qty, { signed: kind === "adjust" });
  if (q === null || (kind !== "count" && q === 0)) return { error: kind === "adjust" ? fr("Écrivez la différence, par exemple -2 pour deux de moins.") : fr("Écrivez une quantité, par exemple 10 ou 2,5.") };
  let c: number | null = null;
  if (kind === "receive" && cost.trim()) {
    c = parseMAD(cost);
    if (c === null) return { error: fr("Écrivez le prix à l'unité, par exemple 180 ou 180,50.") };
  }
  const why = reason.trim().slice(0, 300);
  if (kind !== "receive" && !why) return { error: stockRefusal({ message: "reason_needed" }) };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("move_stock", { p_material: id, p_version: version, p_kind: kind, p_qty: q, p_cost: c as number, p_reason: why || (null as unknown as string) });
  if (error) return { error: stockRefusal(error) };
  refresh();
  return { ok: kind === "receive" ? fr("Réception enregistrée.") : kind === "count" ? fr("Inventaire enregistré.") : fr("Correction enregistrée.") };
}

export type SupplierTyped = { name: string; phone: string; email: string; lead: string; note: string; active: boolean };
export type SupplierState = { seq: number; error?: string; ok?: string; values?: SupplierTyped };

export async function saveSupplier(prev: SupplierState, f: FormData): Promise<SupplierState> {
  await requireCan("purchasing.write");
  const seq = prev.seq + 1;
  const id = String(f.get("id") ?? "");
  if (id && !UUID.test(id)) return { seq, error: stockRefusal({ message: "not_found" }) };
  const s = (k: string) => String(f.get(k) ?? "").trim();
  // the new form sends active=on hidden; an unticked box sends nothing, which archives
  const active = f.get("active") === "on";
  const values = { name: s("name"), phone: s("phone"), email: s("email"), lead: s("lead"), note: s("note"), active };
  if (!s("name")) return { seq, error: fr("Donnez le nom du fournisseur."), values };
  if (s("name").length > 120 || s("phone").length > 40 || s("email").length > 200 || s("note").length > 500) return { seq, error: fr("Un champ est trop long."), values };
  if (s("lead") && !/^\d{1,3}$/.test(s("lead"))) return { seq, error: stockRefusal({ message: "bad_supplier" }), values };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("save_supplier", {
    p_id: (id || null) as string, p_version: Number(f.get("version") ?? 0),
    p: { name: s("name"), phone: s("phone"), email: s("email"), lead_days: s("lead"), note: s("note"), active } as never,
  });
  if (error) return { seq, error: stockRefusal(error), values };
  refresh();
  return { seq, ok: id ? fr("Fournisseur modifié.") : fr("Fournisseur ajouté.") };
}

/** an order's materials, worked out again from its designs */
export async function recalcOrder(number: string): Promise<{ error?: string; ok?: string }> {
  await requireCan("sales.write");
  if (!ORDER.test(number)) return { error: stockRefusal({ message: "not_found" }) };
  const sb = await supabaseServer();
  const { data: o } = await sb.from("orders").select("id").eq("number", number).maybeSingle();
  if (!o) return { error: stockRefusal({ message: "not_found" }) };
  const r = await reserveOrder(sb, o.id);
  if (r.error) return { error: stockRefusal({ message: r.error }) };
  refresh(number);
  return { ok: r.missing.length ? fr("Calculé. Certains matériaux ne sont pas encore dans le stock.") : fr("Matériaux réservés.") };
}

export async function addByHand(number: string, material: string, qty: string): Promise<{ error?: string; ok?: string }> {
  await requireCan("sales.write");
  if (!ORDER.test(number) || !UUID.test(material)) return { error: fr("Choisissez un matériau.") };
  const q = parseQty(qty);
  if (!q) return { error: fr("Écrivez une quantité, par exemple 2 ou 0,5.") };
  const sb = await supabaseServer();
  const { data: o } = await sb.from("orders").select("id").eq("number", number).maybeSingle();
  if (!o) return { error: stockRefusal({ message: "not_found" }) };
  const { error } = await sb.rpc("reserve_by_hand", { p_order: o.id, p_material: material, p_qty: q });
  if (error) return { error: stockRefusal(error) };
  refresh(number);
  return { ok: fr("Matériau ajouté.") };
}

export async function dropReservation(number: string, id: string): Promise<{ error?: string }> {
  await requireCan("sales.write");
  if (!ORDER.test(number) || !UUID.test(id)) return { error: stockRefusal({ message: "not_found" }) };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("drop_reservation", { p_id: id });
  if (error) return { error: stockRefusal(error) };
  refresh(number);
  return {};
}
