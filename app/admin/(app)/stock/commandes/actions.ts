"use server";
import { redirect } from "next/navigation";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { cancelPurchase as cancelCmd, receivePurchase as receiveCmd, savePurchase as saveCmd, sendPurchase as sendCmd } from "@/lib/admin/commands/purchases/purchases";
import { screenMessage } from "@/lib/admin/commands/screen";
import { type StockDiff, countStock as countCmd } from "@/lib/admin/commands/stock/materials";
import { requireCan } from "@/lib/auth/session";
import { type LineIn, purchaseRefusal } from "@/lib/stock/purchase";

/* Purchase orders and the stock count, on the commands purchases.* and stock.count (CON-331). */

const GONE = purchaseRefusal({ message: "not_found" });

export type PurchaseTyped = { supplier: string; expected: string; note: string; lines: LineIn[] };
export type PurchaseState = { seq: number; error?: string; row?: number; values?: PurchaseTyped };

/** a new purchase order, or a draft changed: manager only */
export async function savePurchase(prev: PurchaseState, f: FormData): Promise<PurchaseState> {
  await requireCan("purchasing.write");
  const seq = prev.seq + 1;
  const s = (k: string) => String(f.get(k) ?? "").trim();
  const mats = f.getAll("material").map(String), qtys = f.getAll("qty").map(String), costs = f.getAll("cost").map(String);
  const values: PurchaseTyped = {
    supplier: s("supplier"), expected: s("expected"), note: s("note"),
    lines: mats.map((material, i) => ({ material, qty: qtys[i] ?? "", cost: costs[i] ?? "" })),
  };
  const o = await execute(saveCmd, { id: s("id") || undefined, version: Number(f.get("version") ?? 0), ...values }, await commandCtx());
  if (!o.ok) {
    // the command names a wrong line `lines.<index>`; the form marks that row
    const line = "fields" in o && o.fields ? Object.keys(o.fields)[0]?.match(/^lines\.(\d+)$/)?.[1] : undefined;
    return { seq, error: screenMessage(o, GONE), ...(line !== undefined && { row: Number(line) }), values };
  }
  redirect(`/admin/stock/commandes/${o.value.number}?ok=${o.value.created ? "cree" : "modifie"}`);
}

/** the draft went to the supplier */
export async function sendPurchase(number: string): Promise<{ error?: string }> {
  await requireCan("purchasing.write");
  const o = await execute(sendCmd, { number }, await commandCtx());
  return o.ok ? {} : { error: screenMessage(o, GONE) };
}

export async function cancelPurchase(number: string): Promise<{ error?: string }> {
  await requireCan("purchasing.write");
  const o = await execute(cancelCmd, { number }, await commandCtx());
  return o.ok ? {} : { error: screenMessage(o, GONE) };
}

/** what arrived, line by line: the whole team */
export async function receivePurchase(number: string, got: { line: string; qty: string }[]): Promise<{ error?: string; ok?: string }> {
  await requireCan("stock.move");
  const o = await execute(receiveCmd, { number, lines: got.slice(0, 100) }, await commandCtx());
  return o.ok ? { ok: o.value.status === "received" ? "recu" : "partiel" } : { error: screenMessage(o, GONE) };
}

export type CountResult = { error?: string; diffs?: StockDiff[]; counted?: number };

/** a count session: what is on the shelf, with one reason */
export async function countStock(counts: { material: string; qty: string }[], reason: string): Promise<CountResult> {
  await requireCan("stock.move");
  const o = await execute(countCmd, { counts: counts.slice(0, 500), reason: reason.trim().slice(0, 300) }, await commandCtx());
  return o.ok ? o.value : { error: screenMessage(o, GONE) };
}
