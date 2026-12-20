"use server";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { CASE_STATUS, isCaseKind, isCaseStatus } from "@/lib/aftersales/labels";
import { requireCan } from "@/lib/auth/session";
import { formatMAD, parseMAD } from "@/lib/money";
import { photoPath } from "@/lib/production/photos";
import { uploadLink } from "@/lib/server/privileged/workFiles";
import { refusal } from "@/lib/quotes/labels";
import type { TablesInsert } from "@/lib/db/types";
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

/** opens a case on a delivered order; the number and the warranty come from the database */
export async function openCase(_: CaseState, f: FormData): Promise<CaseState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const order = String(f.get("order") ?? "");
  const kind = f.get("kind");
  const description = text(f, "description", 2000);
  const values = { kind: String(kind ?? ""), description };
  if (!UUID.test(order)) return { seq, values, error: fr("Cette commande n'existe plus.") };
  if (!isCaseKind(kind)) return { seq, values, error: fr("Choisissez le type de problème.") };
  if (!description) return { seq, values, error: fr("Décrivez le problème en quelques mots.") };
  const sb = await supabaseServer();
  // number, delivery day and warranty are set by the trigger (and the grant refuses them from a form)
  const row = { order_id: order, kind, description } as TablesInsert<"aftersales_cases">;
  const { data, error } = await sb.from("aftersales_cases").insert(row).select("number").single();
  if (error || !data) return { seq, values, error: why(error) };
  redirect(`/admin/sav/${data.number}`);
}

/** status, resolution and cost; the version stops two people overwriting each other */
export async function saveCase(_: CaseState, f: FormData): Promise<CaseState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const id = String(f.get("id") ?? "");
  const version = int(f.get("version"));
  if (!UUID.test(id) || version === null) return { seq, error: fr("Rechargez la page.") };
  const status = f.get("status"), kind = f.get("kind");
  if (!isCaseStatus(status) || !isCaseKind(kind)) return { seq, error: fr("Rechargez la page.") };
  const description = text(f, "description", 2000);
  const resolution = text(f, "resolution", 2000);
  const rawCost = text(f, "cost", 20);
  const cost = rawCost ? parseMAD(rawCost) : 0;
  const values = { kind: String(kind), status: String(status), description, resolution, cost: rawCost };
  if (!description) return { seq, values, error: fr("La description ne peut pas être vide.") };
  if (cost === null || cost < 0) return { seq, values, error: fr("Le coût n'est pas un montant valable (ex. 350 ou 350,50).") };
  if (status === "resolved" && !resolution) return { seq, values, error: fr("Écrivez ce qui a été fait avant de marquer le dossier comme réglé.") };

  const sb = await supabaseServer();
  const { data, error } = await sb.from("aftersales_cases")
    .update({ status, kind, description, resolution: resolution || null, cost_c: cost })
    .eq("id", id).eq("version", version).select("number");
  if (error) return { seq, values, error: why(error) };
  if (!data?.length) return { seq, values, error: refusal({ message: "stale" }, formatMAD) };
  revalidatePath(`/admin/sav/${data[0].number}`);
  revalidatePath("/admin/sav");
  const t = await adminT();
  return { seq, ok: t("Enregistré : {status}.", { status: t(CASE_STATUS[status]).toLowerCase() }) };
}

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
