import "server-only";
import { callJson, fromBase64, toBase64 } from "../http";
import { AIError, type ImageAI, type JsonAsk, type Picture, type TextAI, type WriteAsk } from "../types";
import { jsonSchema } from "./openai";

/**
 * Google Gemini: text and images through generateContent.
 * Key: GEMINI_API_KEY. Models: GEMINI_TEXT_MODEL, GEMINI_IMAGE_MODEL.
 */
export const GEMINI_TEXT_DEFAULT = "gemini-3.5-flash-lite";
export const GEMINI_IMAGE_DEFAULT = "gemini-nano-banana-2.1";
const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

type Part = { text?: string; inlineData?: { mimeType?: string; data?: string }; inline_data?: { mime_type?: string; data?: string } };
type Answer = { candidates?: { content?: { parts?: Part[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string } };

const generate = (model: string, body: object, timeoutMs: number) =>
  callJson<Answer>("gemini", `${BASE}/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    body: JSON.stringify(body),
  }, timeoutMs);

const inline = (p: Picture) => ({ inline_data: { mime_type: p.mime, data: toBase64(p.bytes) } });

function parts(r: Answer): Part[] {
  if (r.promptFeedback?.blockReason) throw new AIError("gemini", `refused: ${r.promptFeedback.blockReason}`);
  const c = r.candidates?.[0];
  const p = c?.content?.parts ?? [];
  if (!p.length) throw new AIError("gemini", `empty answer${c?.finishReason ? ` (${c.finishReason})` : ""}`, c?.finishReason !== "SAFETY");
  return p;
}

const textOf = (r: Answer) => {
  const t = parts(r).map((p) => p.text ?? "").join("").trim();
  if (!t) throw new AIError("gemini", "empty answer", true);
  return t;
};

export function geminiText(model = process.env.GEMINI_TEXT_MODEL || GEMINI_TEXT_DEFAULT): TextAI {
  const sys = (s?: string) => (s ? { systemInstruction: { parts: [{ text: s }] } } : {});
  return {
    id: "gemini",
    model,
    async json<T>(ask: JsonAsk<T>): Promise<T> {
      const r = await generate(model, {
        ...sys(ask.system),
        contents: [{ role: "user", parts: [...(ask.images ?? []).map(inline), { text: ask.prompt }] }],
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: jsonSchema(ask.schema), maxOutputTokens: ask.maxTokens ?? 8000 },
      }, 90_000);
      try {
        return ask.schema.parse(JSON.parse(textOf(r)));
      } catch (e) {
        throw e instanceof AIError ? e : new AIError("gemini", "answer did not match the expected shape", true);
      }
    },
    async write(ask: WriteAsk): Promise<string> {
      return textOf(await generate(model, { ...sys(ask.system), contents: [{ role: "user", parts: [{ text: ask.prompt }] }], generationConfig: { maxOutputTokens: ask.maxTokens ?? 2000 } }, 90_000));
    },
  };
}

export function geminiImage(model = process.env.GEMINI_IMAGE_MODEL || GEMINI_IMAGE_DEFAULT): ImageAI {
  // the 2.5 image model takes no size setting; the newer ones accept 2K
  const sized = !model.startsWith("gemini-2.5");
  return {
    id: "gemini",
    model,
    async edit({ prompt, refs, aspect }) {
      const r = await generate(model, {
        contents: [{ role: "user", parts: [...refs.map(inline), { text: prompt }] }],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: aspect, ...(sized ? { imageSize: "2K" } : {}) } },
      }, 240_000);
      const img = parts(r).find((p) => p.inlineData?.data || p.inline_data?.data);
      const data = img?.inlineData?.data ?? img?.inline_data?.data;
      if (!data) throw new AIError("gemini", "no image in the answer (refused, or the prompt needs rewording)");
      return { bytes: fromBase64(data), mime: img?.inlineData?.mimeType ?? img?.inline_data?.mime_type ?? "image/png" };
    },
  };
}
