"use server";
import { adminT } from "@/lib/admin/lang-server";
import { revalidatePath } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { loadDemoWeek, removeDemoFiles } from "@/lib/server/privileged/demo";
import { supabaseServer } from "@/lib/supabase/server";

export type DemoMsg = { ok?: string; error?: string };

const refresh = () => revalidatePath("/admin", "layout");

/** fill the panel with a week of demo work: manager only, once */
export async function loadDemoAction(): Promise<DemoMsg> {
  await requireCan("practice.wipe");
  const t = await adminT();
  const sb = await supabaseServer();
  const { data: now, error } = await sb.rpc("demo_state");
  if (error) return { error: t("Impossible de lire l'état de la démo. Réessayez.") };
  if ((now as { clients: number }).clients > 0) return { error: t("La démo est déjà chargée. Supprimez-la d'abord pour la recharger.") };
  const r = await loadDemoWeek();
  refresh();
  if (!r.ok) return { error: t("La démo s'est arrêtée en route ({why}).", { why: r.error }) };
  return { ok: t("Démo chargée : 9 demandes, {n} commandes ({list}), 12 matériaux, une visite demain.", { n: r.orders.length, list: r.orders.join(", ") }) };
}

/** remove every demo row, then the photos its orders and visits may have gathered */
export async function purgeDemoAction(confirm: string): Promise<DemoMsg> {
  await requireCan("practice.wipe");
  const t = await adminT();
  if (confirm.trim().toUpperCase() !== "SUPPRIMER") return { error: t("Écrivez SUPPRIMER pour confirmer.") };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("purge_demo");
  if (error || !data) return { error: t("La suppression n'a pas abouti. Rien n'a été effacé, réessayez.") };
  const r = data as { clients: number; orders: number; order_ids: string[]; visit_ids: string[]; materials: number; suppliers: number };
  await removeDemoFiles(r);
  refresh();
  return { ok: t("Démo supprimée : {clients} clients, {orders} commandes, {materials} matériaux, {suppliers} fournisseurs. La numérotation reprend après le dernier document réel.", { clients: r.clients, orders: r.orders, materials: r.materials, suppliers: r.suppliers }) };
}
