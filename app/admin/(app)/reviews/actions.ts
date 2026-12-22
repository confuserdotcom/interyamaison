"use server";
import { adminT } from "@/lib/admin/lang-server";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { decideReview as decideCmd } from "@/lib/admin/commands/reviews/reviews";
import { requireCan, type FormState } from "@/lib/auth/session";

/** the manager publishes, hides or reopens a review, corrects a typo or answers it; the site follows at once (reviews.decide) */
export async function decideReview(_: FormState, form: FormData): Promise<FormState> {
  await requireCan("catalogue.write");
  const t = await adminT();
  const act = String(form.get("do") ?? "");
  const id = String(form.get("id") ?? "");
  const o = await execute(decideCmd, {
    id, version: Number(form.get("version")), act,
    reply: act === "reply" ? String(form.get("reply") ?? "") : undefined,
    text: act === "edit" ? String(form.get("text") ?? "") : undefined,
  }, await commandCtx());
  if (!o.ok) {
    if ("malformed" in o) return { error: o.malformed.some((m) => m.startsWith("act")) ? t("Action inconnue.") : t("Avis inconnu.") };
    if ("invalid" in o) return { error: t(o.invalid) };
    if ("conflict" in o) return { error: t(o.conflict) };
    return { error: "failed" in o ? t(o.failed) : t("L'enregistrement a échoué. Réessayez.") };
  }
  const a = o.value.act;
  return {
    ok: a === "approve" ? t("Publié sur le site.") : a === "hide" ? t("Masqué.") : a === "reopen" ? t("Remis à lire.")
      : a === "edit" ? t("Correction enregistrée.") : o.value.replied ? t("Réponse enregistrée.") : t("Réponse retirée."),
  };
}
