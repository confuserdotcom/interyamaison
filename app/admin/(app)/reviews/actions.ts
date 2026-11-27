"use server";
import { revalidatePath, updateTag } from "next/cache";
import { requireCan, type FormState } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

const STATUS = { approve: "approved", hide: "hidden", reopen: "new" } as const;

/** the manager publishes, hides or reopens a review, or answers it; the site follows at once */
export async function decideReview(_: FormState, form: FormData): Promise<FormState> {
  await requireCan("catalogue.write");
  const id = String(form.get("id") ?? ""), version = Number(form.get("version")), act = String(form.get("do") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id) || !Number.isInteger(version)) return { error: "Avis inconnu." };
  let patch: { status?: string; reply?: string | null };
  if (act === "reply") {
    const reply = String(form.get("reply") ?? "").trim();
    if (reply.length > 1500) return { error: "La réponse dépasse 1 500 caractères." };
    patch = { reply: reply || null };
  } else if (act in STATUS) {
    patch = { status: STATUS[act as keyof typeof STATUS] };
  } else return { error: "Action inconnue." };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("reviews").update(patch).eq("id", id).eq("version", version).select("id");
  if (error) return { error: "L'enregistrement a échoué. Réessayez." };
  if (!data?.length) return { error: "Cet avis vient de changer ailleurs. Rechargez la page." };
  updateTag("reviews");
  revalidatePath("/admin/reviews");
  revalidatePath("/admin");
  return {
    ok: act === "approve" ? "Publié sur le site." : act === "hide" ? "Masqué." : act === "reopen" ? "Remis à lire." : patch.reply ? "Réponse enregistrée." : "Réponse retirée.",
  };
}
