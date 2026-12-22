"use server";
import { redirect } from "next/navigation";
import { fr } from "@/lib/admin/i18n/core";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { screenMessage } from "@/lib/admin/commands/screen";
import { moveStock as moveCmd, saveMaterial as saveMaterialCmd } from "@/lib/admin/commands/stock/materials";
import { dropReservation as dropCmd, recalcOrder as recalcCmd, reserveByHand } from "@/lib/admin/commands/stock/reservations";
import { saveSupplier as saveSupplierCmd } from "@/lib/admin/commands/stock/suppliers";
import { requireCan } from "@/lib/auth/session";
import { type MaterialErrors, stockRefusal } from "@/lib/stock/form";

/*
 * The stock pages' actions: each reads its form and runs a command from lib/admin/commands/stock
 * (CON-331), the same code the assistant runs. Messages are French; the page translates them.
 */

const GONE = stockRefusal({ message: "not_found" });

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

/** which record a form edits: none for a new one */
const edited = (f: FormData) => ({ id: String(f.get("id") ?? "") || undefined, version: Number(f.get("version") ?? 0) });

/** add a material (with what is on the shelf) or change one: manager only */
export async function saveMaterial(prev: MaterialState, f: FormData): Promise<MaterialState> {
  await requireCan("purchasing.write");
  const seq = prev.seq + 1;
  const { on_hand, ...values } = typed(f);
  const o = await execute(saveMaterialCmd, { ...edited(f), ...values, onHand: on_hand }, await commandCtx());
  if (!o.ok) return { seq, error: screenMessage(o, GONE), ...("fields" in o && { errors: o.fields as MaterialErrors }), values: typed(f) };
  redirect(`/admin/stock/${o.value.id}?ok=${o.value.created ? "ajoute" : "modifie"}`);
}

/** receive, correct or count: the whole team, from the phone */
export async function moveStock(id: string, version: number, kind: string, qty: string, cost: string, reason: string): Promise<{ error?: string; ok?: string }> {
  await requireCan("stock.move");
  const o = await execute(moveCmd, { id, version, kind, qty, cost, reason: reason.trim().slice(0, 300) }, await commandCtx());
  if (!o.ok) return { error: screenMessage(o, GONE) };
  return { ok: kind === "receive" ? fr("Réception enregistrée.") : kind === "count" ? fr("Inventaire enregistré.") : fr("Correction enregistrée.") };
}

export type SupplierTyped = { name: string; phone: string; email: string; lead: string; note: string; active: boolean };
export type SupplierState = { seq: number; error?: string; ok?: string; values?: SupplierTyped };

export async function saveSupplier(prev: SupplierState, f: FormData): Promise<SupplierState> {
  await requireCan("purchasing.write");
  const seq = prev.seq + 1;
  const s = (k: string) => String(f.get(k) ?? "").trim();
  // the new form sends active=on hidden; an unticked box sends nothing, which archives
  const values = { name: s("name"), phone: s("phone"), email: s("email"), lead: s("lead"), note: s("note"), active: f.get("active") === "on" };
  const o = await execute(saveSupplierCmd, { ...edited(f), ...values }, await commandCtx());
  if (!o.ok) return { seq, error: screenMessage(o, GONE), values };
  return { seq, ok: o.value.created ? fr("Fournisseur ajouté.") : fr("Fournisseur modifié.") };
}

/** an order's materials, worked out again from its designs */
export async function recalcOrder(number: string): Promise<{ error?: string; ok?: string }> {
  await requireCan("sales.write");
  const o = await execute(recalcCmd, { number }, await commandCtx());
  if (!o.ok) return { error: screenMessage(o, GONE) };
  return { ok: o.value.missing.length ? fr("Calculé. Certains matériaux ne sont pas encore dans le stock.") : fr("Matériaux réservés.") };
}

export async function addByHand(number: string, material: string, qty: string): Promise<{ error?: string; ok?: string }> {
  await requireCan("sales.write");
  const o = await execute(reserveByHand, { number, material, qty }, await commandCtx());
  return o.ok ? { ok: fr("Matériau ajouté.") } : { error: screenMessage(o, fr("Choisissez un matériau.")) };
}

export async function dropReservation(number: string, id: string): Promise<{ error?: string }> {
  await requireCan("sales.write");
  const o = await execute(dropCmd, { number, id }, await commandCtx());
  return o.ok ? {} : { error: screenMessage(o, GONE) };
}
