"use server";
import { adminT } from "@/lib/admin/lang-server";
import { revalidatePath } from "next/cache";
import { requireCan, type FormState } from "@/lib/auth/session";
import { runNow } from "@/lib/automations/db";
import { AUTOMATIONS, isAutomation, readWait } from "@/lib/automations/labels";
import { KEYS } from "@/lib/automations/run";
import { supabaseServer } from "@/lib/supabase/server";

export async function saveAutomation(_: FormState, form: FormData): Promise<FormState> {
  await requireCan("automations");
  const t = await adminT();
  const id = form.get("id"), version = Number(form.get("version"));
  if (!isAutomation(id) || !Number.isInteger(version)) return { error: t("Réglage inconnu.") };
  const wait = readWait(id, form.get("wait"));
  const u = AUTOMATIONS[id].unit;
  if (wait === null && u) return { error: t("Choisissez entre {min} et {max} {unit}.", { min: u.min, max: u.max, unit: t(u.suffix) }) };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("automations").update({ enabled: form.get("enabled") === "on", wait: wait ?? 0 })
    .eq("id", id).eq("version", version).select("id");
  if (error) return { error: t("L'enregistrement a échoué.") };
  if (!data?.length) return { error: t("Ce réglage vient de changer ailleurs. Rechargez la page.") };
  revalidatePath("/admin/settings/automations");
  return { ok: t("Enregistré.") };
}

export async function runAutomationsNow(): Promise<FormState> {
  await requireCan("automations");
  const t = await adminT();
  const r = await runNow();
  revalidatePath("/admin/settings/automations");
  if (r.off) return { error: t("Les e-mails ne sont pas encore branchés : rien ne peut partir.") };
  if (r.error) return { error: t("La base de données n'a pas répondu. Réessayez dans un moment.") };
  const sent = KEYS.reduce((n, k) => n + (r[k]?.sent ?? 0), 0), failed = KEYS.reduce((n, k) => n + (r[k]?.failed ?? 0), 0);
  if (failed) return { error: t.n(failed, "{n} envoi a échoué ; il repartira à la prochaine heure.", "{n} envois ont échoué ; ils repartiront à la prochaine heure.") };
  return { ok: sent ? t.n(sent, "{n} élément envoyé.", "{n} éléments envoyés.") : t("Rien à envoyer pour l'instant.") };
}
