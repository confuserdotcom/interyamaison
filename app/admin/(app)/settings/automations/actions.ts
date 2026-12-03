"use server";
import { revalidatePath } from "next/cache";
import { requireCan, type FormState } from "@/lib/auth/session";
import { runNow } from "@/lib/automations/db";
import { AUTOMATIONS, isAutomation, readWait } from "@/lib/automations/labels";
import { KEYS } from "@/lib/automations/run";
import { supabaseServer } from "@/lib/supabase/server";

export async function saveAutomation(_: FormState, form: FormData): Promise<FormState> {
  await requireCan("automations");
  const id = form.get("id"), version = Number(form.get("version"));
  if (!isAutomation(id) || !Number.isInteger(version)) return { error: "Réglage inconnu." };
  const wait = readWait(id, form.get("wait"));
  const u = AUTOMATIONS[id].unit;
  if (wait === null && u) return { error: `Choisissez entre ${u.min} et ${u.max} ${u.suffix}.` };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("automations").update({ enabled: form.get("enabled") === "on", wait: wait ?? 0 })
    .eq("id", id).eq("version", version).select("id");
  if (error) return { error: "L'enregistrement a échoué." };
  if (!data?.length) return { error: "Ce réglage vient de changer ailleurs. Rechargez la page." };
  revalidatePath("/admin/settings/automations");
  return { ok: "Enregistré." };
}

export async function runAutomationsNow(): Promise<FormState> {
  await requireCan("automations");
  const r = await runNow();
  revalidatePath("/admin/settings/automations");
  if (r.off) return { error: "Les e-mails ne sont pas encore branchés : rien ne peut partir." };
  if (r.error) return { error: "La base de données n'a pas répondu. Réessayez dans un moment." };
  const sent = KEYS.reduce((n, k) => n + (r[k]?.sent ?? 0), 0), failed = KEYS.reduce((n, k) => n + (r[k]?.failed ?? 0), 0);
  if (failed) return { error: `${failed} envoi${failed > 1 ? "s ont" : " a"} échoué ; ils repartiront à la prochaine heure.` };
  return { ok: sent ? `${sent} élément${sent > 1 ? "s" : ""} envoyé${sent > 1 ? "s" : ""}.` : "Rien à envoyer pour l'instant." };
}
