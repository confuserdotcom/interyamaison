"use server";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { openCase as openCmd, saveCase as saveCmd } from "@/lib/admin/commands/aftersales/cases";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { screenMessage } from "@/lib/admin/commands/screen";
import { CASE_STATUS } from "@/lib/aftersales/labels";
import { requireCan } from "@/lib/auth/session";
import { formatMAD } from "@/lib/money";
import { photoPath } from "@/lib/production/photos";
import { uploadLink } from "@/lib/server/privileged/workFiles";
import { refusal } from "@/lib/quotes/labels";
import { supabaseServer } from "@/lib/supabase/server";

/** `values` brings back what was typed: React empties a form after its action, so a refused form is rebuilt from it */
export type CaseValues = { kind?: string; description?: string; resolution?: string; cost?: string; status?: string };
export type CaseState = { seq: number; ok?: string; error?: string; values?: CaseValues };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const seqOf = (f: FormData) => Number(f.get("seq") ?? 0) + 1;
const int = (v: unknown) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null);

function why(e: { message?: string } | null): string {
  switch (e?.message) {
    case "not_delivered": return fr("Cette commande n'a pas encore été livrée : un dossier SAV s'ouvre après la livraison.");
    case "too_many": return fr("12 photos au plus par dossier.");
    case "bad_photo": return fr("La photo n'est pas arrivée. Réessayez.");
    case "locked": return fr("Ce dossier ne peut pas changer de commande.");
    default: return refusal(e, formatMAD);
  }
}

/** opens a case on a delivered order (aftersales.open), then opens the case */
export async function openCase(_: CaseState, f: FormData): Promise<CaseState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const description = text(f, "description", 2000);
  const values = { kind: String(f.get("kind") ?? ""), description };
  const o = await execute(openCmd, { order: String(f.get("order") ?? ""), kind: values.kind, description }, await commandCtx());
  if (!o.ok) {
    if ("malformed" in o) return { seq, values, error: o.malformed.some((m) => m.startsWith("kind")) ? fr("Choisissez le type de problème.") : fr("Cette commande n'existe plus.") };
    return { seq, values, error: screenMessage(o) };
  }
  redirect(`/admin/sav/${o.value.number}`);
}

/** status, resolution and cost; the version stops two people overwriting each other (aftersales.save) */
export async function saveCase(_: CaseState, f: FormData): Promise<CaseState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const version = int(f.get("version"));
  if (version === null) return { seq, error: fr("Rechargez la page.") };
  const values = {
    kind: String(f.get("kind") ?? ""), status: String(f.get("status") ?? ""),
    description: text(f, "description", 2000), resolution: text(f, "resolution", 2000), cost: text(f, "cost", 20),
  };
  const o = await execute(saveCmd, { id: String(f.get("id") ?? ""), version, ...values }, await commandCtx());
  if (!o.ok) return "malformed" in o ? { seq, error: fr("Rechargez la page.") } : { seq, values, error: screenMessage(o) };
  const t = await adminT();
  return { seq, ok: t("Enregistré : {status}.", { status: t(CASE_STATUS[o.value.status]).toLowerCase() }) };
}

/*
 * Adding a photo takes a file, so it stays a screen action (as the catalogue's uploadProductPhoto):
 * the assistant does not upload files.
 */

/** the case, as this person may see it */
async function load(id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("aftersales_cases").select("id, number, order_id, photos").eq("id", id).maybeSingle();
  return data ? { sb, c: data } : null;
}

/** step 1: a one-time upload link; the photo lives in the order's private folder */
export async function startCasePhoto(caseId: string): Promise<{ error?: string; url?: string; path?: string }> {
  await requireCan("sales.write");
  const x = await load(caseId);
  if (!x) return { error: fr("Ce dossier n'existe plus.") };
  if (x.c.photos.length >= 12) return { error: why({ message: "too_many" }) };
  const path = photoPath(x.c.order_id);
  const link = await uploadLink(path);
  if (!link) return { error: fr("L'envoi de photos n'est pas disponible pour le moment. Réessayez plus tard.") };
  return { url: link.url, path };
}

/** step 2: the database checks the file is really there before adding it */
export async function saveCasePhoto(caseId: string, path: string): Promise<{ error?: string }> {
  await requireCan("sales.write");
  const x = await load(caseId);
  if (!x) return { error: fr("Ce dossier n'existe plus.") };
  const { error } = await x.sb.rpc("add_case_photo", { p_case: x.c.id, p_path: String(path ?? "") });
  if (error) return { error: why(error) };
  revalidatePath(`/admin/sav/${x.c.number}`);
  return {};
}
