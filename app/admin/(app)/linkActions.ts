"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { refusal } from "@/lib/quotes/labels";
import { formatMAD } from "@/lib/money";
import { supabaseServer } from "@/lib/supabase/server";

export type LinkActState = { seq: number; ok?: string; error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** the page to show again: only our own admin pages */
const back = (f: FormData) => {
  const p = String(f.get("path") ?? "");
  return /^\/admin\/(orders\/C|quotes\/DV)-\d{4}-\d{4,}$/.test(p) ? p : null;
};

/** manager: a delivered client's link stays open 90 more days */
export async function extendClientLink(prev: LinkActState, f: FormData): Promise<LinkActState> {
  await requireCan("pricing.override");
  const seq = prev.seq + 1;
  const id = String(f.get("link") ?? "");
  if (!UUID.test(id)) return { seq, error: fr("Ce lien n'existe plus.") };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("extend_client_link", { p_link: id, p_days: 90 });
  if (error) return { seq, error: refusal(error, formatMAD) };
  const p = back(f);
  if (p) revalidatePath(p);
  return { seq, ok: fr("Lien prolongé de 90 jours.") };
}

/** manager: the old link stops at once, the thread gets a new one */
export async function resetClientLink(prev: LinkActState, f: FormData): Promise<LinkActState> {
  await requireCan("pricing.override");
  const seq = prev.seq + 1;
  const id = String(f.get("link") ?? "");
  if (!UUID.test(id)) return { seq, error: fr("Ce lien n'existe plus.") };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("reset_client_link", { p_link: id });
  if (error) return { seq, error: refusal(error, formatMAD) };
  const p = back(f);
  if (p) revalidatePath(p);
  return { seq, ok: fr("Nouveau lien prêt : l'ancien ne marche plus. Envoyez le nouveau au client.") };
}
