"use server";
import { adminT } from "@/lib/admin/lang-server";
import { revalidatePath } from "next/cache";
import { type PromptId, DEFAULT_PROMPTS } from "@/lib/ai/prompts";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

/** `body` is what is stored after a save ("" = the built-in text), so the box shows exactly that */
export type PromptState = { seq: number; ok?: string; error?: string; version?: number; body?: string };

const isId = (x: unknown): x is PromptId => typeof x === "string" && Object.hasOwn(DEFAULT_PROMPTS, x);

/** saves the manager's text; the same text as the default (or an empty box) stores "" so later code updates still apply */
export async function savePrompt(prev: PromptState, f: FormData): Promise<PromptState> {
  await requireCan("automations");
  const t = await adminT();
  const seq = prev.seq + 1;
  const id = f.get("id");
  const version = Number(f.get("version"));
  if (!isId(id) || !Number.isInteger(version)) return { seq, error: t("Rechargez la page.") };
  const reset = f.get("reset") === "1";
  const raw = reset ? "" : String(f.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (raw.length > 4000) return { seq, version, error: t("4 000 caractères au plus.") };
  const body = raw === DEFAULT_PROMPTS[id].trim() ? "" : raw;
  const sb = await supabaseServer();
  const { data, error } = await sb.from("ai_prompts").update({ body }).eq("id", id).eq("version", version).select("version").maybeSingle();
  if (error) return { seq, version, error: t("Enregistrement impossible. Réessayez.") };
  if (!data) return { seq, version, error: t("Quelqu'un vient de modifier ce texte. Rechargez la page, puis refaites votre changement.") };
  revalidatePath("/admin/settings/ai");
  return { seq, version: data.version, body, ok: reset || !body ? t("Texte d'origine remis.") : t("Enregistré : les prochains brouillons et photos l'utilisent.") };
}
