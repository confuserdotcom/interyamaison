"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCan } from "@/lib/auth/session";
import { parseQty } from "@/lib/stock/bom";
import { type LineIn, PURCHASE_NUMBER, parseLines, purchaseRefusal } from "@/lib/stock/purchase";
import { supabaseServer } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function refresh(number?: string) {
  revalidatePath("/admin/stock", "layout");
  revalidatePath("/admin");
  if (number) revalidatePath(`/admin/stock/commandes/${number}`);
}

export type PurchaseTyped = { supplier: string; expected: string; note: string; lines: LineIn[] };
export type PurchaseState = { seq: number; error?: string; row?: number; values?: PurchaseTyped };

/** a new purchase order, or a draft changed: manager only */
export async function savePurchase(prev: PurchaseState, f: FormData): Promise<PurchaseState> {
  await requireCan("purchasing.write");
  const seq = prev.seq + 1;
  const id = String(f.get("id") ?? "");
  const s = (k: string) => String(f.get(k) ?? "").trim();
  const mats = f.getAll("material").map(String), qtys = f.getAll("qty").map(String), costs = f.getAll("cost").map(String);
  const rows: LineIn[] = mats.map((material, i) => ({ material, qty: qtys[i] ?? "", cost: costs[i] ?? "" }));
  const values: PurchaseTyped = { supplier: s("supplier"), expected: s("expected"), note: s("note"), lines: rows };
  if (id && !UUID.test(id)) return { seq, error: purchaseRefusal({ message: "not_found" }), values };
  if (!UUID.test(values.supplier)) return { seq, error: purchaseRefusal({ message: "supplier_needed" }), values };
  if (values.expected && !DAY.test(values.expected)) return { seq, error: fr("La date n'est pas valable."), values };
  if (values.note.length > 500) return { seq, error: fr("La note fait 500 caractères au plus."), values };
  const r = parseLines(rows);
  if ("error" in r) return { seq, error: r.error, row: r.row, values };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("save_purchase", {
    p_id: (id || null) as string, p_version: Number(f.get("version") ?? 0),
    p: { supplier_id: values.supplier, expected_on: values.expected, note: values.note, lines: r.lines } as never,
  });
  if (error || !data) return { seq, error: purchaseRefusal(error), values };
  refresh(data);
  redirect(`/admin/stock/commandes/${data}?ok=${id ? "modifie" : "cree"}`);
}

async function byNumber(number: string) {
  if (!PURCHASE_NUMBER.test(number)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("purchase_orders").select("id, version").eq("number", number).maybeSingle();
  return data ? { sb, ...data } : null;
}

/** the draft went to the supplier */
export async function sendPurchase(number: string): Promise<{ error?: string }> {
  await requireCan("purchasing.write");
  const p = await byNumber(number);
  if (!p) return { error: purchaseRefusal({ message: "not_found" }) };
  const { error } = await p.sb.rpc("send_purchase", { p_id: p.id, p_version: p.version });
  if (error) return { error: purchaseRefusal(error) };
  refresh(number);
  return {};
}

export async function cancelPurchase(number: string): Promise<{ error?: string }> {
  await requireCan("purchasing.write");
  const p = await byNumber(number);
  if (!p) return { error: purchaseRefusal({ message: "not_found" }) };
  const { error } = await p.sb.rpc("cancel_purchase", { p_id: p.id, p_version: p.version });
  if (error) return { error: purchaseRefusal(error) };
  refresh(number);
  return {};
}

/** what arrived, line by line: the whole team */
export async function receivePurchase(number: string, got: { line: string; qty: string }[]): Promise<{ error?: string; ok?: string }> {
  await requireCan("stock.move");
  const p = await byNumber(number);
  if (!p) return { error: purchaseRefusal({ message: "not_found" }) };
  const lines: { line: string; qty: number }[] = [];
  for (const g of got.slice(0, 100)) {
    if (!UUID.test(g.line)) return { error: purchaseRefusal({ message: "bad_lines" }) };
    if (!g.qty.trim()) continue;
    const q = parseQty(g.qty);
    if (q === null) return { error: fr("Écrivez une quantité, par exemple 10 ou 2,5.") };
    if (q > 0) lines.push({ line: g.line, qty: q });
  }
  if (!lines.length) return { error: purchaseRefusal({ message: "nothing_received" }) };
  const { data, error } = await p.sb.rpc("receive_purchase", { p_id: p.id, p_version: p.version, p_lines: lines as never });
  if (error) return { error: purchaseRefusal(error) };
  refresh(number);
  return { ok: data === "received" ? "recu" : "partiel" };
}

export type CountResult = { error?: string; diffs?: { material: string; name: string; unit: string; was: number; now: number; diff: number }[]; counted?: number };

/** a count session: what is on the shelf, with one reason */
export async function countStock(counts: { material: string; qty: string }[], reason: string): Promise<CountResult> {
  await requireCan("stock.move");
  const list: { material: string; qty: number }[] = [];
  for (const c of counts.slice(0, 500)) {
    if (!c.qty.trim()) continue;
    if (!UUID.test(c.material)) return { error: purchaseRefusal({ message: "not_found" }) };
    const q = parseQty(c.qty);
    if (q === null) return { error: fr("Une quantité n'est pas un nombre : écrivez par exemple 12 ou 2,5.") };
    list.push({ material: c.material, qty: q });
  }
  if (!list.length) return { error: purchaseRefusal({ message: "nothing_counted" }) };
  const why = reason.trim().slice(0, 300);
  if (!why) return { error: purchaseRefusal({ message: "reason_needed" }) };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("count_stock", { p_counts: list as never, p_reason: why });
  if (error) return { error: purchaseRefusal(error) };
  refresh();
  return { diffs: (data ?? []) as CountResult["diffs"], counted: list.length };
}
