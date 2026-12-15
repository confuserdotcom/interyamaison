"use server";
import { after } from "next/server";
import { getPrompt } from "@/lib/ai/getPrompt";
import { AIError, imageAI, textAI } from "@/lib/ai/index";
import { runJob } from "@/lib/ai/jobs";
import { Plan, type Shot, planPrompt, shotPrompt, templateShots } from "@/lib/ai/photoStudio";
import { fr } from "@/lib/admin/i18n/core";
import { requireCan } from "@/lib/auth/session";
import { type CategoryId, categoryIds } from "@/lib/shop/catalog";
import { supabaseServer } from "@/lib/supabase/server";

const TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_BYTES = 8 * 1024 * 1024;

export type StudioPlan = {
  ai: boolean;
  /** an image key is set: shots can be made here */
  canGenerate: boolean;
  /** the source photo, stored once so every shot reuses it */
  source?: string;
  product: string;
  name?: string; kind?: string; description?: string; category: CategoryId;
  issues: string[];
  shots: Shot[];
  error?: string;
};

/**
 * Stores the photo, then asks the text AI (whichever key is set) to look at it and plan the
 * shots. Without a text key, or if it fails, the templates for the chosen family are used:
 * the studio never stops because a provider is down.
 */
export async function planShots(form: FormData): Promise<StudioPlan> {
  await requireCan("sales.write");
  const file = form.get("photo");
  const chosen = String(form.get("category") ?? "miroirs");
  const category = (categoryIds.includes(chosen as CategoryId) ? chosen : "miroirs") as CategoryId;
  const canGenerate = !!imageAI();
  const style = await getPrompt("studio");
  const fallback = (error?: string, source?: string): StudioPlan => ({ ai: false, canGenerate, source, product: "the product in the reference photo", category, issues: [], shots: templateShots(category, undefined, style), error });
  if (!(file instanceof File) || !TYPES.includes(file.type as (typeof TYPES)[number])) return fallback(fr("Choisissez une photo JPG, PNG ou WebP."));
  if (file.size > MAX_BYTES) return fallback(fr("Photo trop lourde (8 Mo au plus)."));

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sb = await supabaseServer();
  const path = `studio/${new Date().toISOString().slice(0, 10)}/src-${crypto.randomUUID()}.${file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg"}`;
  const ai = textAI();
  // the upload and the AI's look at the photo run side by side: the slower one sets the wait
  const [up, plan] = await Promise.all([
    canGenerate ? sb.storage.from("products").upload(path, bytes, { contentType: file.type, cacheControl: "31536000" }) : Promise.resolve(null),
    ai
      ? ai.json({ name: "shot_plan", schema: Plan, maxTokens: 6000, images: [{ bytes, mime: file.type }], prompt: `${planPrompt(style)}\nThe team filed it under: ${category}.` })
          .catch((e: unknown) => {
            console.error("[photo studio]", e instanceof AIError ? `${e.service}: ${e.message}` : e);
            return null;
          })
      : Promise.resolve(null),
  ]);
  const source = up && !up.error ? sb.storage.from("products").getPublicUrl(path).data.publicUrl : undefined;
  if (up?.error) console.error("[photo studio] source upload", up.error.message);
  if (!ai) return fallback(undefined, source);
  if (!plan) return fallback(fr("L’IA ne répond pas : voici les prises de vue standard."), source);
  return {
    ai: true, canGenerate, source, product: plan.product, name: plan.name_fr, kind: plan.kind_fr, description: plan.description_fr, category: plan.category, issues: plan.photo_issues,
    shots: plan.shots.slice(0, 6).map((s) => ({ id: s.id, angle: s.angle, purpose: s.purpose, prompt: shotPrompt(plan.product, s.scene, style) })),
  };
}

export type QueuedShot = { job?: string; error?: string };

/**
 * Queues one picture and returns at once; the picture is made after the answer is sent
 * (and by the hourly sweep if this server is stopped first). The page polls `shotStatus`.
 */
export async function queueShot(source: string, prompt: string, angle: string): Promise<QueuedShot> {
  const me = await requireCan("sales.write");
  if (!imageAI()) return { error: fr("Aucune clé d’images : copiez le prompt dans votre outil d’images.") };
  if (!source.startsWith("https://") && !source.startsWith("http://")) return { error: fr("La photo de départ n’a pas été enregistrée : rechargez-la.") };
  const p = prompt.trim().slice(0, 6000);
  if (!p) return { error: fr("Prompt vide.") };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("ai_jobs").insert({ kind: "studio_shot", input: { prompt: p, source, angle: angle.slice(0, 120) }, created_by: me.id }).select("id").single();
  if (error || !data) {
    console.error("queueShot", error?.message);
    return { error: fr("File d’attente indisponible. Réessayez dans un moment.") };
  }

  after(() => runJob(data.id));
  return { job: data.id };
}

export type ShotStatus = { id: string; status: "queued" | "running" | "done" | "failed"; url?: string; error?: string; provider?: string };

/** the state of a few jobs, for the page's poll; cheap: one indexed read */
export async function shotStatus(ids: string[]): Promise<ShotStatus[]> {
  await requireCan("sales.write");
  const list = ids.filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 20);
  if (!list.length) return [];
  const sb = await supabaseServer();
  const { data } = await sb.from("ai_jobs").select("id, status, result_url, error, provider").in("id", list);
  return (data ?? []).map((j) => ({ id: j.id, status: j.status as ShotStatus["status"], url: j.result_url ?? undefined, error: j.error ?? undefined, provider: j.provider ?? undefined }));
}
