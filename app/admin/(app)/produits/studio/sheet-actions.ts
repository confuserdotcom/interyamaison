"use server";
import { fr } from "@/lib/admin/i18n/core";
import { approvePhoto as approveCommand } from "@/lib/admin/commands/catalogue/approvePhoto";
import { rejectPhoto as rejectCommand } from "@/lib/admin/commands/catalogue/rejectPhoto";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { screenMessage } from "@/lib/admin/commands/screen";
import { requireCan } from "@/lib/auth/session";

export type SheetResult = { ok?: string; error?: string };

const field = (f: FormData, k: string) => String(f.get(k) ?? "");
// a slug or address the command cannot read is not one of this product's pictures
const notHere = fr("Cette image ne vient pas du dossier de ce produit.");

/** puts a proposed picture live, through the `catalogue.approve_photo` command (CON-351); the rules live there */
export async function approvePhoto(form: FormData): Promise<SheetResult> {
  await requireCan("catalogue.write");
  // the size the browser measured; missing or not a number, the command uses its default
  const n = (k: string) => { const v = Number(field(form, k)); return field(form, k) !== "" && Number.isFinite(v) ? v : undefined; };
  const o = await execute(approveCommand, { slug: field(form, "slug"), url: field(form, "url"), w: n("w"), h: n("h") }, await commandCtx());
  return o.ok ? { ok: fr("Photo publiée sur la fiche produit.") } : { error: screenMessage(o, notHere) };
}

/** removes a proposed picture, through the `catalogue.reject_photo` command (CON-351) */
export async function rejectPhoto(form: FormData): Promise<SheetResult> {
  await requireCan("catalogue.write");
  const o = await execute(rejectCommand, { slug: field(form, "slug"), url: field(form, "url") }, await commandCtx());
  return o.ok ? { ok: fr("Photo retirée.") } : { error: screenMessage(o, notHere) };
}
