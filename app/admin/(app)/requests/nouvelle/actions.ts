"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCan } from "@/lib/auth/session";
import { type EnterField, type EnterValues, parseEnter, readEnter } from "@/lib/requests/enter";
import { supabaseServer } from "@/lib/supabase/server";

export type EnterState = { seq: number; values?: EnterValues; error?: string; errors?: Partial<Record<EnterField, string>> };

/**
 * Writes down a request for a client who phones or walks in (CON-313). The database finds the
 * client by phone, or makes the card, then the request opens like any other.
 */
export async function enterRequest(prev: EnterState, f: FormData): Promise<EnterState> {
  await requireCan("sales.write");
  const seq = prev.seq + 1;
  const values = readEnter((k) => f.get(k));
  const p = parseEnter(values);
  if (!p.ok) return { seq, values, errors: p.errors, error: fr("Corrigez les champs en rouge.") };

  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("enter_request", { p: p.row });
  if (error || !data?.[0]) {
    if (error?.message === "blocked") return { seq, values, errors: { phone: fr("Ce client est bloqué : débloquez sa fiche pour noter une demande.") }, error: fr("Corrigez les champs en rouge.") };
    if (error?.message === "phone") return { seq, values, errors: { phone: fr("Ce numéro ne semble pas complet.") }, error: fr("Corrigez les champs en rouge.") };
    return { seq, values, error: fr("La demande n'a pas été enregistrée. Réessayez.") };
  }
  revalidatePath("/admin/requests");
  revalidatePath("/admin");
  redirect(`/admin/requests/${data[0].number}`);
}
