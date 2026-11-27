"use server";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MODEL, claude } from "@/lib/ai/claude";
import { PLAN_PROMPT, Plan, type Shot, shotPrompt, templateShots } from "@/lib/ai/photoStudio";
import { requireCan } from "@/lib/auth/session";
import { type CategoryId, categoryIds } from "@/lib/shop/catalog";
import { supabaseServer } from "@/lib/supabase/server";

const TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type StudioPlan = {
  ai: boolean;
  canGenerate: boolean;
  product: string;
  name?: string; kind?: string; description?: string; category: CategoryId;
  issues: string[];
  shots: Shot[];
  error?: string;
};

/** looks at the photo and plans the shots; without a key, falls back to the templates for the chosen family */
export async function planShots(form: FormData): Promise<StudioPlan> {
  await requireCan("sales.write");
  const file = form.get("photo");
  const chosen = String(form.get("category") ?? "miroirs");
  const category = (categoryIds.includes(chosen as CategoryId) ? chosen : "miroirs") as CategoryId;
  const canGenerate = !!process.env.GEMINI_API_KEY;
  const fallback = (error?: string): StudioPlan => ({ ai: false, canGenerate, product: "the product in the reference photo", category, issues: [], shots: templateShots(category), error });
  if (!(file instanceof File) || !TYPES.includes(file.type as (typeof TYPES)[number])) return fallback("Choisissez une photo JPG, PNG ou WebP.");
  const ai = claude();
  if (!ai) return fallback();
  try {
    const bytes = Buffer.from(await file.arrayBuffer()).toString("base64");
    const r = await ai.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      output_config: { effort: "medium", format: zodOutputFormat(Plan) },
      messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: file.type as (typeof TYPES)[number], data: bytes } },
        { type: "text", text: `${PLAN_PROMPT}\nThe team filed it under: ${category}.` },
      ] }],
    });
    const p = r.parsed_output;
    if (!p) return fallback("L’IA n’a pas pu analyser la photo : voici les prises de vue standard.");
    return {
      ai: true, canGenerate, product: p.product, name: p.name_fr, kind: p.kind_fr, description: p.description_fr, category: p.category, issues: p.photo_issues,
      shots: p.shots.slice(0, 6).map((s) => ({ id: s.id, angle: s.angle, purpose: s.purpose, prompt: shotPrompt(p.product, s.scene) })),
    };
  } catch (e) {
    console.error("[photo studio]", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    return fallback("L’IA ne répond pas : voici les prises de vue standard.");
  }
}

/**
 * One picture: Gemini's image model, given the original photo and the shot's
 * prompt. The result is stored with the product photos.
 */
export async function makeShot(form: FormData): Promise<{ url?: string; error?: string }> {
  await requireCan("sales.write");
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { error: "Ajoutez GEMINI_API_KEY pour générer les images ici, ou copiez le prompt dans votre outil d’images." };
  const file = form.get("photo");
  const prompt = String(form.get("prompt") ?? "").slice(0, 4000);
  if (!(file instanceof File) || !prompt) return { error: "Photo ou prompt manquant." };
  const model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    signal: AbortSignal.timeout(120_000),
    body: JSON.stringify({
      contents: [{ parts: [{ inline_data: { mime_type: file.type, data } }, { text: prompt }] }],
      generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "4:5" } },
    }),
  }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }) as Response);
  if (!res.ok) return { error: `Génération impossible (${res.status}) : ${(await res.text()).slice(0, 200)}` };
  const json = await res.json();
  const part = json?.candidates?.[0]?.content?.parts?.find((p: { inlineData?: { data: string; mimeType: string } }) => p.inlineData);
  if (!part) return { error: "Le modèle n’a pas renvoyé d’image (contenu refusé ou prompt à reformuler)." };
  const bytes = Buffer.from(part.inlineData.data, "base64");
  const mime = part.inlineData.mimeType || "image/png";
  const sb = await supabaseServer();
  const path = `studio/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${mime.includes("jpeg") ? "jpg" : "png"}`;
  const { error } = await sb.storage.from("products").upload(path, bytes, { contentType: mime });
  if (error) return { error: `Image créée mais non enregistrée : ${error.message}` };
  return { url: sb.storage.from("products").getPublicUrl(path).data.publicUrl };
}
