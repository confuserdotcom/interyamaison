"use server";
import { revalidatePath } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { loadDemo } from "@/lib/demo/load";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";

export type DemoMsg = { ok?: string; error?: string };

const refresh = () => revalidatePath("/admin", "layout");

/** fill the panel with a week of demo work: manager only, once */
export async function loadDemoAction(): Promise<DemoMsg> {
  const me = await requireCan("practice.wipe");
  const sb = await supabaseServer();
  const { data: now, error } = await sb.rpc("demo_state");
  if (error) return { error: "Impossible de lire l'état de la démo. Réessayez." };
  if ((now as { clients: number }).clients > 0) return { error: "La démo est déjà chargée. Supprimez-la d'abord pour la recharger." };
  const r = await loadDemo(sb, supabaseService(), me);
  refresh();
  if (!r.ok) return { error: `La démo s'est arrêtée en route (${r.error}).` };
  return { ok: `Démo chargée : 9 demandes, ${r.orders.length} commandes (${r.orders.join(", ")}), 12 matériaux, une visite demain.` };
}

/** remove every demo row, then the photos its orders and visits may have gathered */
export async function purgeDemoAction(confirm: string): Promise<DemoMsg> {
  await requireCan("practice.wipe");
  if (confirm.trim().toUpperCase() !== "SUPPRIMER") return { error: "Écrivez SUPPRIMER pour confirmer." };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("purge_demo");
  if (error || !data) return { error: "La suppression n'a pas abouti. Rien n'a été effacé, réessayez." };
  const r = data as { clients: number; orders: number; order_ids: string[]; visit_ids: string[]; materials: number; suppliers: number };
  // photos and signatures live in storage, outside the database transaction
  const files = supabaseService().storage.from("work");
  for (const folder of [...r.order_ids.map((id) => `orders/${id}`), ...r.visit_ids.map((id) => `visits/${id}`)]) {
    const { data: list } = await files.list(folder, { limit: 1000 });
    if (list?.length) await files.remove(list.map((f) => `${folder}/${f.name}`));
  }
  refresh();
  return { ok: `Démo supprimée : ${r.clients} clients, ${r.orders} commandes, ${r.materials} matériaux, ${r.suppliers} fournisseurs. La numérotation reprend après le dernier document réel.` };
}
